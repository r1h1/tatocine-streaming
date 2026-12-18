package app.tatocine.tv;

import android.app.Activity;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * TatoCine para Google TV / Android TV.
 * La app web va DENTRO de la APK (assets/site): no depende de Vercel ni de Netlify para abrir. Se sirve con un origen https propio
 * (appassets.androidplatform.net, el reservado por Android para esto), así funcionan localStorage, el Service Worker (caché de TMDB e imágenes)
 * y la CSP igual que en la web. Solo TMDB y los reproductores de terceros usan Internet.
 * Mando: la cruceta y OK llegan a la página como flechas y Enter (la app ya navega con el foco); ATRÁS cierra lo abierto y, en Inicio, pide
 * pulsarlo otra vez para salir. Los vídeos de los reproductores pueden ir a pantalla completa (onShowCustomView).
 */
public class MainActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net";
    static final String START = "https://" + HOST + "/index.html";

    private WebView web;
    private FrameLayout root;
    private View fullView;
    private WebChromeClient.CustomViewCallback fullCallback;
    private long lastBack;
    private final String token = java.util.UUID.randomUUID().toString();
    private PointerView pointer;
    private boolean pointerOn, pointerHidden;
    private boolean stopped, clearOnLoad;           // al salir de la app se detiene todo; al volver, recarga completa
    private int revealKey = -1;
    /** Pantalla completa: el puntero se oculta tras 3 s sin tocar el mando (como un ratón en YouTube o Netflix) */
    private final Runnable hidePointer = new Runnable() {
        @Override
        public void run() {
            if (!pointerOn || fullView == null || downPending) return;
            pointerHidden = true;
            pointer.setVisibility(View.GONE);
            // Si el ratón quedó sobre la barra de controles (p. ej. tras pulsar «pantalla completa»), muchos reproductores (videoapi) la dejan visible:
            // se aparta al centro del vídeo y luego «sale», y el reproductor oculta sus controles. El puntero vuelve a su sitio al mostrarse.
            float sx = px, sy = py;
            hover();                                            // primero un movimiento donde está: la vista de pantalla completa (recién añadida) queda registrada bajo el ratón
            px = -40f; py = -40f;                               // y luego fuera de la pantalla: Android le entrega la «salida» y el reproductor oculta sus controles (:hover)
            hover();
            generic(MotionEvent.ACTION_HOVER_EXIT, 0);
            if (fullView != null) {
                MotionEvent ex = pointerEvent(MotionEvent.ACTION_HOVER_EXIT, android.view.InputDevice.SOURCE_MOUSE, MotionEvent.TOOL_TYPE_MOUSE, 0);
                fullView.dispatchGenericMotionEvent(ex);
                ex.recycle();
            }
            px = sx; py = sy;
        }
    };

    private void schedulePointerHide() {
        root.removeCallbacks(hidePointer);
        if (pointerOn && fullView != null) root.postDelayed(hidePointer, 3000);
    }

    private void showPointerAgain() {
        root.removeCallbacks(hidePointer);
        pointerHidden = false;
        if (pointerOn) { pointer.setVisibility(View.VISIBLE); pointer.bringToFront(); placePointer(); }
    }
    private float px, py;
    private long touchDown, lastMove;
    private boolean downPending, upPending;
    static final int REQ_VOICE = 41;
    /** 14 dic 2026 (QA-10): importar (selector de archivos) y exportar (guardar archivo) la copia de seguridad, el diagnóstico y las imágenes. */
    static final int REQ_FILE = 43, REQ_SAVE = 44;
    private ValueCallback<Uri[]> fileCallback;
    private final java.util.ArrayDeque<Object[]> saveQueue = new java.util.ArrayDeque<Object[]>();   // {nombre, tipo, bytes}
    private Object[] saving;
    /** Hay una ventana propia abierta (selector de archivos, guardar, voz del sistema): onStop NO vacía la página, así el resultado llega a la página viva. */
    private boolean ownActivity;
    /** 14 dic 2026 (QA-11): enlaces externos propios que se abren en el navegador del sistema (los mismos que en Windows y iPhone/Mac). */
    static final String[] TRUSTED = { "github.com", "www.themoviedb.org", "themoviedb.org", "brave.com" };
    private volatile String playerUrl;
    /** Control remoto del reproductor (js/player/tv-remote.js): 0 cerrado · 1 puntero · 2 video (las flechas y OK van a window.tcRemote) · 3 panel (foco normal). */
    private volatile boolean playerOpen;
    private int playerMode;
    private boolean pointerReturns;                 // puntero abierto desde el video: tras 3 s sin tocar nada vuelve a él
    private final Runnable pointerIdle = new Runnable() { @Override public void run() { if (playerMode == 1 && pointerReturns && !downPending) remote("idle", 0); } };

    private void remote(String k, int rep) {
        if (web != null) web.evaluateJavascript("window.tcRemote&&window.tcRemote(" + org.json.JSONObject.quote(k) + "," + rep + ")", null);
    }

    private void schedulePointerIdle() {
        root.removeCallbacks(pointerIdle);
        if (playerMode == 1 && pointerReturns) root.postDelayed(pointerIdle, 3000);   // 18 dic 2026: 3 s sin tocar nada → se oculta el puntero
    }

    /** El ratón virtual «sale» de la pantalla: los reproductores ocultan sus controles (los muestran solo con :hover / movimiento). */
    private void mouseOut() {
        if (root == null) return;
        float sx = px, sy = py;
        try {
            hover();
            px = -40f; py = -40f;
            hover();
            generic(MotionEvent.ACTION_HOVER_EXIT, 0);
        } catch (Throwable ignored) { }
        px = sx; py = sy;
    }

    /** true si la tecla es del reproductor: las de Play/Pausa/adelantar siempre; flechas y OK solo en el modo video. */
    private boolean remoteKey(KeyEvent e) {
        if (playerMode == 0) return false;
        int k = e.getKeyCode();
        String n = k == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE || k == KeyEvent.KEYCODE_HEADSETHOOK || k == KeyEvent.KEYCODE_SPACE ? "playpause" : k == KeyEvent.KEYCODE_MEDIA_PLAY ? "play"
                : k == KeyEvent.KEYCODE_MEDIA_PAUSE || k == KeyEvent.KEYCODE_MEDIA_STOP ? "pause"
                : k == KeyEvent.KEYCODE_MEDIA_FAST_FORWARD ? "ff" : k == KeyEvent.KEYCODE_MEDIA_REWIND ? "rw" : null;
        if (n == null && playerMode == 2) {
            n = k == KeyEvent.KEYCODE_DPAD_CENTER || k == KeyEvent.KEYCODE_ENTER || k == KeyEvent.KEYCODE_NUMPAD_ENTER || k == KeyEvent.KEYCODE_BUTTON_A ? "ok"
                    : k == KeyEvent.KEYCODE_DPAD_LEFT ? "left" : k == KeyEvent.KEYCODE_DPAD_RIGHT ? "right"
                    : k == KeyEvent.KEYCODE_DPAD_UP ? "up" : k == KeyEvent.KEYCODE_DPAD_DOWN ? "down" : null;
        }
        if (n == null) return false;
        if (e.getAction() == KeyEvent.ACTION_DOWN) remote(n, e.getRepeatCount());
        return true;
    }
    private String userAgent;
    /** Reproductores de terceros: animaciones infinitas (zoom lento del fondo, onda del botón «play») y desenfoques (backdrop-filter) que la TV recalcula en
     *  cada cuadro. Medido en una Xiaomi MZTU0: con el reproductor abierto, la app pasaba de 3 % a 112 % de CPU solo por eso, y el vídeo perdía cuadros. */
    static final String PLAYER_STYLE = "<style id=\"tatocine-tv\">*,*::before,*::after{animation:none!important;transition:none!important;"
            + "backdrop-filter:none!important;-webkit-backdrop-filter:none!important}</style>"
            // En una TV no hay orientación que bloquear: screen.orientation.lock() rechaza y algunos reproductores abortan la pantalla completa. Se ignora el error.
            + "<script>try{var so=screen.orientation;if(so&&so.lock){var l=so.lock.bind(so);so.lock=function(){return l.apply(null,arguments).catch(function(){})}}}catch(e){}</script>";

    /** 15 dic 2026 · MovieMaster salta solo entre sus opciones internas cuando el vídeo se corta. Este observador mira el TEXTO en pantalla («Conectando con
     *  Opción N») y, si el vídeo ya había arrancado y la persona no acaba de elegir opción o idioma, avisa a TatoCine («tc:opcion»), que lo detiene y pregunta.
     *  16 dic 2026 («en el capítulo dos no se podía escoger el audio»): cualquier clic o tecla de la persona dentro del reproductor en los últimos 15 s cuenta
     *  como elección suya (antes solo un clic sobre un texto «Opción N / Latino / Castellano / Subtitulado» en 10 s: elegir el idioma ya empezado el
     *  episodio podía tomarse como salto y quitar el reproductor). Los saltos solos ocurren sin tocar nada, así que se siguen detectando. */
    static final String MM_WATCH = "<script>(function(){var played=false,pick=0,sent=false;"
            + "document.addEventListener('timeupdate',function(e){if(e.target&&e.target.currentTime>1)played=true},true);"
            + "var touch=function(){pick=Date.now()};['click','pointerdown','touchstart','keydown'].forEach(function(n){document.addEventListener(n,touch,true)});"
            + "new MutationObserver(function(l){if(sent||!played)return;for(var k=0;k<l.length;k++){var n=l[k].target,t=n&&n.textContent||'';"
            + "if(t.length<160&&/Conectando con/i.test(t)){if(Date.now()-pick<15000)return;sent=true;"
            + "parent.postMessage({type:'tc:opcion'},'https://" + HOST + "');return}}}).observe(document,{childList:true,subtree:true,characterData:true});})();</script>";

    /** 16 dic 2026 · Control remoto sobre el video («el servidor 2 no me deja pausar»): va en los documentos del reproductor, también en los marcos anidados
     *  (OP2 = videoapi → vimeos). Solo usa el &lt;video&gt; estándar: obedece {tc:"cmd"} de la página de TatoCine y avisa {type:"tc:st"} (pausa, tiempo, duración). */
    static final String PLAYER_REMOTE_JS = "(function(){if(window.__tcR||window.top===window)return;window.__tcR=1;var H='https://" + HOST + "',cur=null,last=0;"
            + "function vid(){var b=null,m=0;document.querySelectorAll('video').forEach(function(v){var a=v.clientWidth*v.clientHeight+(v.readyState>0?1:0);if(a>m){m=a;b=v}});return b||cur}"
            + "function say(v){if(!v)return;last=Date.now();try{window.top.postMessage({type:'tc:st',p:v.paused,t:v.currentTime||0,d:isFinite(v.duration)?v.duration:0},H)}catch(e){}}"
            + "['play','playing','pause','seeked','loadedmetadata'].forEach(function(n){document.addEventListener(n,function(e){if(e.target&&e.target.tagName==='VIDEO'){cur=e.target;say(vid())}},true)});"
            + "document.addEventListener('timeupdate',function(e){if(e.target&&e.target.tagName==='VIDEO'&&Date.now()-last>900){cur=e.target;say(vid())}},true);"
            + "window.addEventListener('message',function(e){var d=e.data;if(e.origin!==H||!d||d.tc!=='cmd')return;var v=vid();if(!v)return;try{"
            + "if(d.c==='pause')v.pause();else if(d.c==='play'){var p=v.play();if(p&&p.catch)p.catch(function(){say(v)})}"
            + "else if(d.c==='seek'){var t=v.currentTime+Number(d.by||0);if(isFinite(v.duration))t=Math.min(t,v.duration-2);v.currentTime=Math.max(0,t)}}catch(x){}setTimeout(function(){say(v)},150)});"
            + "})();";
    static final String PLAYER_REMOTE = "<script>" + PLAYER_REMOTE_JS + "</script>";

    /** true = el script del control corre solo al empezar cada documento (todos los marcos). OP2 vuelve a pedir su página con un POST y ahí playerDocument no llega. */
    private volatile boolean docStart;

    private void installRemote() {
        docStart = false;
        if (!isTv()) return;
        try {
            ClassLoader cl = Build.VERSION.SDK_INT >= 28 ? WebView.getWebViewClassLoader() : null;
            if (cl == null) return;
            java.lang.reflect.InvocationHandler fh = (java.lang.reflect.InvocationHandler) Class.forName("org.chromium.support_lib_glue.SupportLibReflectionUtil", false, cl)
                    .getDeclaredMethod("createWebViewProviderFactory").invoke(null);
            org.chromium.support_lib_boundary.WebViewProviderFactoryBoundaryInterface f = (org.chromium.support_lib_boundary.WebViewProviderFactoryBoundaryInterface) java.lang.reflect.Proxy.newProxyInstance(MainActivity.class.getClassLoader(), new Class<?>[] { org.chromium.support_lib_boundary.WebViewProviderFactoryBoundaryInterface.class }, fh);
            boolean has = false;
            for (String x : f.getSupportedFeatures()) if (x != null && x.startsWith("DOCUMENT_START_SCRIPT")) has = true;
            if (!has) return;
            org.chromium.support_lib_boundary.WebViewProviderBoundaryInterface p = (org.chromium.support_lib_boundary.WebViewProviderBoundaryInterface) java.lang.reflect.Proxy.newProxyInstance(MainActivity.class.getClassLoader(), new Class<?>[] { org.chromium.support_lib_boundary.WebViewProviderBoundaryInterface.class }, f.createWebView(web));
            p.addDocumentStartJavaScript(PLAYER_REMOTE_JS, new String[] { "*" });
            docStart = true;
        } catch (Throwable t) { ErrLog.add("app", "control del reproductor sin script de inicio: " + t, ""); }      // WebView viejo: queda playerDocument y el puntero
    }

    /** 7 dic 2026 · Pantallas de 90/120/144 Hz: se pide el modo de mayor frecuencia con la misma resolución (la web y el desplazamiento van más fluidos). */
    private void preferHighRefreshRate() {
        if (Build.VERSION.SDK_INT < 23) return;
        if (getPackageManager().hasSystemFeature("android.software.leanback")) return;   // TV: cambiar de modo apaga la pantalla unos segundos
        try {
            android.view.Display d = getWindowManager().getDefaultDisplay();
            android.view.Display.Mode cur = d.getMode(), best = cur;
            for (android.view.Display.Mode m : d.getSupportedModes()) {
                if (m.getPhysicalWidth() == cur.getPhysicalWidth() && m.getPhysicalHeight() == cur.getPhysicalHeight() && m.getRefreshRate() > best.getRefreshRate()) best = m;
            }
            if (best.getModeId() != cur.getModeId()) {
                WindowManager.LayoutParams lp = getWindow().getAttributes();
                lp.preferredDisplayModeId = best.getModeId();
                getWindow().setAttributes(lp);
            }
        } catch (Throwable ignored) { }
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        preferHighRefreshRate();
        ErrLog.init(this);
        final Thread.UncaughtExceptionHandler prevHandler = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler(new Thread.UncaughtExceptionHandler() {
            @Override public void uncaughtException(Thread th, Throwable ex) {
                StackTraceElement[] st = ex.getStackTrace();
                ErrLog.add("nativo", String.valueOf(ex), st.length > 0 ? st[0].toString() : "");
                if (prevHandler != null) prevHandler.uncaughtException(th, ex);
            }
        });
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON | WindowManager.LayoutParams.FLAG_FULLSCREEN);
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        pointer = new PointerView(this);
        pointer.setVisibility(View.GONE);
        root.addView(pointer, new FrameLayout.LayoutParams(64, 64));                // se ajusta al tamaño de la flecha en placePointer()
        setContentView(root);
        hideSystemUi();
        preferHighestRefreshRate();

        //@DEBUG@
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUseWideViewPort(true);                 // respeta la <meta viewport> (la app se ve al 90 % en TV)
        s.setLoadWithOverviewMode(true);
        s.setTextZoom(100);                         // el tamaño de letra del sistema no deforma la app
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setSupportMultipleWindows(false);         // sin ventanas emergentes (anuncios de los reproductores)
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        if (Build.VERSION.SDK_INT >= 21) s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        // En un televisor la web lo detecta (html.tc-tv: escala al 90 %, foco visible para el mando); en teléfonos y tabletas se usa como app normal
        s.setUserAgentString(s.getUserAgentString() + (isTv() ? " TatoCineTV/1.0 (Android TV)" : " TatoCineApp/1.0"));
        userAgent = s.getUserAgentString();

        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        if (Build.VERSION.SDK_INT >= 21) cm.setAcceptThirdPartyCookies(web, true);    // algunos reproductores las necesitan

        installRemote();
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (blocked(request.getUrl())) return emptyResponse(!request.isForMainFrame() && isDocument(request));
                WebResourceResponse p = playerDocument(request);
                return p != null ? p : asset(request.getUrl());
            }

            @SuppressWarnings("deprecation")
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, String url) {
                return asset(Uri.parse(url));
            }

            /** La ventana principal nunca sale de la app (redirecciones de anuncios); los reproductores van en marcos y no pasan por aquí. */
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                if (u != null && HOST.equals(u.getHost())) return false;
                // QA-11: un toque de la persona en un enlace propio (GitHub: descargar/actualizar apps, aviso legal) se abre en el navegador del sistema
                if (u != null && request.isForMainFrame() && (Build.VERSION.SDK_INT < 24 || request.hasGesture()) && trustedExternal(u)) openExternal(u);
                return true;
            }

            @SuppressWarnings("deprecation")
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {   // solo Android < 7 (sin hasGesture)
                Uri u = Uri.parse(url);
                if (u != null && HOST.equals(u.getHost())) return false;
                if (u != null && trustedExternal(u)) openExternal(u);
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                Uri u = url == null ? null : Uri.parse(url);
                if (u != null && HOST.equals(u.getHost())) { view.evaluateJavascript("window.__tcNT=" + org.json.JSONObject.quote(token) + ";", null); view.evaluateJavascript(DOWNLOAD_SHIM, null); }
                if (clearOnLoad && u != null && HOST.equals(u.getHost())) { clearOnLoad = false; view.clearHistory(); }   // Atrás no vuelve a la página en blanco
                setPointer(false, 0.5f, 0.5f);                    // una página nueva nunca hereda el puntero
            }

            @Override
            public boolean onRenderProcessGone(WebView view, android.webkit.RenderProcessGoneDetail detail) {
                ErrLog.add("webview", "motor del WebView cerrado (crash=" + (Build.VERSION.SDK_INT >= 26 && detail.didCrash()) + ")", "");
                // 14 dic 2026 (QA-12): la vista muerta se quita y se destruye (no se vuelve a usar) y se cuentan las caídas: con más de 2 en 60 s
                // no se retoma el título (era lo que volvía a tumbar el motor) y con más de 4 se muestra una pantalla de error en lugar de reintentar sin fin.
                android.content.SharedPreferences sp = getSharedPreferences("tc", MODE_PRIVATE);
                long now = System.currentTimeMillis(), first = sp.getLong("crashT", 0);
                int n = sp.getInt("crashN", 0);
                if (now - first > 60000 || now < first) { first = now; n = 0; }
                n++;
                sp.edit().putLong("crashT", first).putInt("crashN", n).putBoolean("resume", n <= 2).apply();   // 7 dic 2026: al volver, retoma el título que se veía
                if (view == web) {
                    try { root.removeView(web); } catch (Throwable ignored) { }
                    try { web.destroy(); } catch (Throwable ignored) { }
                    web = null;
                }
                fullView = null; fullCallback = null;
                if (n > 4) { showCrashScreen(); return true; }
                recreate();                          // si el motor del WebView se cae (poca memoria), la app se recupera sola
                return true;
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {   // pantalla completa de los reproductores
                if (fullView != null) { callback.onCustomViewHidden(); return; }
                // 18 dic 2026 (dueño: «al darle play se pone sola en pantalla completa con un reproductor propio y deja el otro minimizado; le doy otra vez a
                // pantalla completa dentro del reproductor y ahí se pierde»). En la TV con el reproductor abierto hay UNA sola pantalla completa: la de la
                // página (js/player/tv-remote.js, tcFull), que estira el iframe correcto. La del reproductor de terceros (vista nativa encima, con la página
                // oculta) se rechaza y se convierte en esa; Atrás la quita sin recargar el video.
                if (isTv() && playerMode != 0 && web != null) {
                    // Se suelta un instante después: rechazarla dentro de esta misma llamada no la cierra y el iframe quedaba «en pantalla completa» para siempre
                    final CustomViewCallback cb = callback;
                    root.postDelayed(new Runnable() { @Override public void run() { try { cb.onCustomViewHidden(); } catch (Throwable ignored) { } } }, 80);
                    web.evaluateJavascript("window.tcFull&&window.tcFull(true)", null);
                    return;
                }
                fullView = view;
                fullCallback = callback;
                root.addView(view, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
                web.setVisibility(View.GONE);
                pointer.bringToFront();
                // 18 dic 2026 (reporte del dueño: «se pone en pantalla completa y se ve el cursor ahí»): al entrar a pantalla completa el puntero se
                // esconde de inmediato, salvo que la persona lo haya pedido con ↓ desde el video (pointerReturns). Vuelve con cualquier flecha.
                if (pointerOn && !pointerReturns) { root.removeCallbacks(hidePointer); root.postDelayed(hidePointer, 300); } else schedulePointerHide();
                hideSystemUi();
            }

            @Override
            public void onHideCustomView() { exitFullscreen(); }

            @Override
            public boolean onCreateWindow(WebView view, boolean dialog, boolean userGesture, android.os.Message resultMsg) { return false; }

            @Override
            public void onPermissionRequest(PermissionRequest request) { request.deny(); }

            /** 14 dic 2026 (QA-10): <input type=file> (importar copia, subir captura del QR) abre el selector de documentos del sistema. */
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCallback != null) { try { fileCallback.onReceiveValue(null); } catch (Throwable ignored) { } fileCallback = null; }
                boolean images = false;
                String[] acc = params == null ? null : params.getAcceptTypes();
                if (acc != null && acc.length > 0) {
                    images = true;
                    for (String a : acc) if (a == null || !a.trim().toLowerCase(java.util.Locale.ROOT).startsWith("image/")) { images = false; break; }
                }
                // JSON: sin filtro de tipo (muchos gestores de archivos marcan .json como «octet-stream» o «text/plain» y lo dejarían gris)
                String type = images ? "image/*" : "*/*";
                android.content.Intent[] tries = {
                        new android.content.Intent(android.content.Intent.ACTION_OPEN_DOCUMENT),
                        new android.content.Intent(android.content.Intent.ACTION_GET_CONTENT) };
                for (android.content.Intent i : tries) {
                    i.addCategory(android.content.Intent.CATEGORY_OPENABLE);
                    i.setType(type);
                    try {
                        fileCallback = cb;
                        ownActivity = true;
                        startActivityForResult(i, REQ_FILE);
                        return true;
                    } catch (Throwable t) {
                        fileCallback = null;
                        ownActivity = false;
                    }
                }
                Toast.makeText(MainActivity.this, "Este equipo no tiene selector de archivos. Usa la transferencia con código QR.", Toast.LENGTH_LONG).show();
                return false;
            }

            @Override
            public Bitmap getDefaultVideoPoster() {            // sin el ícono gris de «play» de Android sobre los vídeos
                return Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888);
            }
        });

        // 14 dic 2026 (QA-10): descargas. Las de la propia página (blob:/data: con <a download>) las captura DOWNLOAD_SHIM y llegan por
        // TatoNative.saveFile; esto es el respaldo para blob: de la página principal y para enlaces https propios (se abren en el navegador).
        web.setDownloadListener(new android.webkit.DownloadListener() {
            @Override
            public void onDownloadStart(String url, String ua, String disposition, String mimetype, long length) {
                if (url == null || web == null) return;
                if (url.startsWith("blob:")) {
                    String name = android.webkit.URLUtil.guessFileName(url, disposition, mimetype);
                    web.evaluateJavascript("window.__tcSaveBlobUrl&&window.__tcSaveBlobUrl(" + org.json.JSONObject.quote(url) + "," + org.json.JSONObject.quote(name) + ")", null);
                    return;
                }
                Uri u = Uri.parse(url);
                if (("https".equals(u.getScheme())) && trustedExternal(u)) openExternal(u);
                // data: y el resto: no se descargan aquí (podrían venir de un reproductor de terceros)
            }
        });

        if (Build.VERSION.SDK_INT >= 24) {
            try {
                ServiceWorkerController.getInstance().setServiceWorkerClient(new ServiceWorkerClient() {
                    @Override
                    public WebResourceResponse shouldInterceptRequest(WebResourceRequest request) { return asset(request.getUrl()); }
                });
            } catch (Throwable ignored) { }
        }

        // Puente con la web (TatoNative). addJavascriptInterface lo inyecta en TODOS los marcos, también en los reproductores de terceros: por eso cada acción
        // exige un token aleatorio que solo recibe la página principal de la app (onPageFinished → evaluateJavascript, que corre solo en el marco principal).
        web.addJavascriptInterface(new NativeBridge(), "TatoNative");

        web.setFocusable(true);
        web.setFocusableInTouchMode(true);
        web.requestFocus();
        boolean resume = getSharedPreferences("tc", MODE_PRIVATE).getBoolean("resume", false);
        if (resume) getSharedPreferences("tc", MODE_PRIVATE).edit().remove("resume").apply();
        web.loadUrl(resume ? START + "?resume=1" : START);   // siempre fresca; tras una caída del motor, la web retoma lo que se veía
        guardStorage();                                       // 5.43: la caché del WebView no crece sin límite
        if (!online()) Toast.makeText(this, "Sin conexión a Internet: el catálogo y los reproductores la necesitan.", Toast.LENGTH_LONG).show();
    }

    /**
     * Documento del reproductor (la URL exacta que avisó la página): se descarga aquí, se le añade PLAYER_STYLE en <head> y se entrega al WebView. Si algo no
     * cuadra (redirección, error, otro tipo, página enorme…) devuelve null y el WebView lo carga como siempre: nunca se rompe la reproducción.
     */
    private WebResourceResponse playerDocument(WebResourceRequest r) {
        if (r == null || r.isForMainFrame() || !"GET".equalsIgnoreCase(r.getMethod())) return null;
        Uri u = r.getUrl();
        if (u == null || HOST.equals(u.getHost())) return null;
        // 16 dic 2026: además del documento principal del reproductor, sus marcos internos (el <video> de OP2 está en uno) mientras el reproductor esté abierto
        final boolean top = playerUrl != null && playerUrl.equals(u.toString());
        if (!top && !(playerOpen && !docStart && "https".equals(u.getScheme()) && isDocument(r))) return null;
        final String target = u.toString();
        if (top) playerUrl = null;                                                       // una sola vez por carga (las recargas internas del reproductor van normales)
        java.net.HttpURLConnection c = null;
        try {
            c = (java.net.HttpURLConnection) new java.net.URL(target).openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(8000);
            c.setReadTimeout(15000);
            Map<String, String> h = r.getRequestHeaders();
            if (h != null) for (Map.Entry<String, String> e : h.entrySet()) {
                String k = e.getKey();
                if (k == null || k.equalsIgnoreCase("Accept-Encoding") || k.equalsIgnoreCase("Host") || k.equalsIgnoreCase("Cookie")) continue;
                c.setRequestProperty(k, e.getValue());
            }
            if (userAgent != null) c.setRequestProperty("User-Agent", userAgent);
            if (h == null || !(h.containsKey("Referer") || h.containsKey("referer"))) c.setRequestProperty("Referer", "https://" + HOST + "/");   // referrerpolicy="origin"
            String ck = CookieManager.getInstance().getCookie(target);
            if (ck != null) c.setRequestProperty("Cookie", ck);
            int code = c.getResponseCode();
            Map<String, java.util.List<String>> rh = c.getHeaderFields();
            java.util.List<String> set = rh.get("Set-Cookie");
            if (set != null) for (String v : set) CookieManager.getInstance().setCookie(target, v);
            String ct = c.getContentType();
            if (code != 200 || ct == null || !ct.toLowerCase(java.util.Locale.ROOT).contains("text/html")) { c.disconnect(); return null; }
            String cs = "utf-8";
            java.util.regex.Matcher m = java.util.regex.Pattern.compile("charset=([\\w-]+)", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(ct);
            if (m.find()) cs = m.group(1);
            InputStream in = c.getInputStream();
            java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) { bo.write(buf, 0, n); if (bo.size() > 4 * 1024 * 1024) { c.disconnect(); return null; } }
            in.close();
            String html = new String(bo.toByteArray(), cs);
            // Página de «no disponible» (p. ej. videoapi sin ese título): se avisa a TatoCine para que avise sin esperar.
            if (top && html.length() < 20000 && (html.contains("Contenido no disponible") || html.contains("no está disponible") || html.contains("Content not available"))) {
                final String bad = target;
                runOnUiThread(new Runnable() { @Override public void run() { try { web.evaluateJavascript("window.dispatchEvent(new CustomEvent('tc-player-unavailable',{detail:" + org.json.JSONObject.quote(bad) + "}))", null); } catch (Throwable ignored) { } } });
            }
            int hd = html.toLowerCase(java.util.Locale.ROOT).indexOf("<head");
            int end = hd >= 0 ? html.indexOf('>', hd) : -1;
            String host = u.getHost() == null ? "" : u.getHost();
            String extra = host.equals("moviemaster.lat") || host.endsWith(".moviemaster.lat") ? PLAYER_STYLE + PLAYER_REMOTE + MM_WATCH : PLAYER_STYLE + PLAYER_REMOTE;
            html = end >= 0 ? html.substring(0, end + 1) + extra + html.substring(end + 1) : extra + html;
            Map<String, String> out = new HashMap<>();
            for (Map.Entry<String, java.util.List<String>> e : rh.entrySet()) {
                String k = e.getKey();
                if (k == null || e.getValue() == null) continue;
                String lk = k.toLowerCase(java.util.Locale.ROOT);
                if (lk.startsWith("content-security-policy") || lk.equals("content-length") || lk.equals("content-encoding") || lk.equals("transfer-encoding") || lk.equals("set-cookie")) continue;
                out.put(k, android.text.TextUtils.join(", ", e.getValue()));
            }
            return new WebResourceResponse("text/html", cs, 200, "OK", out, new ByteArrayInputStream(html.getBytes(cs)));
        } catch (Throwable t) {
            if (c != null) try { c.disconnect(); } catch (Throwable ignored) { }
            return null;
        }
    }

    /**
     * Anuncios y rastreadores que cargan los reproductores de terceros (medido en la TV: ENG1 cargaba histats, dtscout, crwdcntrl, mrktmtrcs, onaudience; ESP5,
     * premilkyway). Se responden vacíos: menos red y CPU en la TV. Solo dominios de publicidad/estadística conocidos: NUNCA los que sirven el vídeo.
     */
    static final String[] BLOCK = {
            "premilkyway.com", "histats.com", "dtscout.com", "dtscdn.com", "crwdcntrl.net", "mrktmtrcs.net", "onaudience.com", "cloudflareinsights.com",
            "doubleclick.net", "googlesyndication.com", "googleadservices.com", "google-analytics.com", "googletagmanager.com", "adservice.google.com",
            "popads.net", "popcash.net", "propellerads.com", "adsterra.com", "a-ads.com", "exoclick.com", "juicyads.com", "onclickads.net", "adcash.com",
            "hilltopads.net", "mgid.com", "taboola.com", "outbrain.com", "clickadu.com", "yandex.ru", "mc.yandex.com", "scorecardresearch.com", "quantserve.com",
            // Medido en la TV y el PC (nov 2026): anuncios de ESP5 (ventanas para adultos/apuestas) y de ESP4
            "bulldozerefficientvista.com", "darnobedienceupscale.com", "bashirian.biz", "servetraff.com", "adtrafficquality.google", "mc.yandex.ru",
            // 30 nov 2026 (bloqueador de la app): anuncio de video antes de la película de OP2/OP3 (videoapi/videoapp → vimeos) y redes que SOLO
            // sirven publicidad (nunca el video, el audio ni los subtítulos de los reproductores)
            "agl003.com", "adnxs.com", "pubmatic.com", "rubiconproject.com", "openx.net", "criteo.com", "criteo.net", "amazon-adsystem.com",
            "adform.net", "smartadserver.com", "spotxchange.com", "springserve.com", "vidoomy.com", "33across.com", "galaksion.com",
            "onclickperformance.com", "adskeeper.com", "realsrv.com", "trafficjunky.net", "pushwhy.com", "richpush.co", "notix.io",
            // 30 nov 2026: anuncio previo de vimeos (OP2/VIM): red de video adangle, su CDN del «preroll_ru» (red agl) y el registro de impresiones.
            // El video de la película viene de vimeos.net / vimeos.zip: esos NO se bloquean
            "adangle.online", "b5c1d2e8c9982e3b965a27ac72ru7284cc.com", "onelink.me",
            // 2 dic 2026: anuncio de casino («1xbet») en OP1 con «Mexicali»: el reproductor pidió reichelcormier.bid y v.quickcore.fun (el video de
            // la película de OP1 viene de latgw.fun / api-encrypted.moviemaster.lat / tiktokcdn: esos NO se tocan)
            "reichelcormier.bid", "quickcore.fun", "1xbet.com", "1xbet.mobi", "1x-bet.com", "melbet.com", "mostbet.com", "betwinner.com", "1win.pro",
            "pin-up.casino", "pinup.casino", "stake.com", "linebet.com", "22bet.com", "bc.game"
    };
    /** Palabras de casas de apuestas/casinos en el nombre del dominio (cambian de dominio a diario: 1xbet-xx.com, 1xbetxxx.top…). */
    static final String[] BLOCK_WORDS = { "1xbet", "1x-bet", "xbet-", "melbet", "mostbet", "betwinner", "pin-up", "pinup", "casino", "linebet", "22bet", "1win." };

    /** 7 dic 2026 (decisión del dueño): los reproductores que exigen anuncios (UnLimPlay) solo se desbloquean si la persona ACEPTA en TatoCine
     *  («Este reproductor funciona con anuncios: ¿verlo o cambiar de servidor?»). adsConsent lo fija la página (TatoNative.adsConsent) y allowAds
     *  solo vale mientras el reproductor activo sea ese servidor. Las apuestas/casinos, las ventanas emergentes y salir de TatoCine siguen bloqueados. */
    static volatile boolean adsConsent = false, allowAds = false;
    static boolean adsHost(String url) { return url != null && (url.startsWith("https://unlimplay.com/") || url.startsWith("https://www.unlimplay.com/")); }

    static boolean blocked(Uri u) {
        String h = u == null ? null : u.getHost();
        if (h == null) return false;
        h = h.toLowerCase(java.util.Locale.ROOT);
        if (!allowAds) for (String b : BLOCK) if (h.equals(b) || h.endsWith("." + b)) return true;
        for (String w : BLOCK_WORDS) if (h.contains(w)) return true;
        return false;
    }

    static boolean isDocument(WebResourceRequest r) {
        Map<String, String> h = r.getRequestHeaders();
        String a = h == null ? null : (h.containsKey("Accept") ? h.get("Accept") : h.get("accept"));
        return a != null && a.startsWith("text/html");
    }

    private WebResourceResponse emptyResponse(boolean html) {
        return new WebResourceResponse(html ? "text/html" : "text/plain", "utf-8", 200, "OK", new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
    }

    /** Archivos de la app servidos desde assets/site con su tipo correcto (el ?v= de las rutas se ignora). */
    private WebResourceResponse asset(Uri u) {
        if (u == null || !HOST.equals(u.getHost())) return null;
        String path = u.getPath();
        if (path == null || path.equals("/") || path.isEmpty()) path = "/index.html";
        path = path.substring(1);
        if (path.contains("..")) return notFound();
        try {
            InputStream in = getAssets().open("site/" + path);
            String mime = mime(path);
            WebResourceResponse res = new WebResourceResponse(mime, mime.startsWith("text/") || mime.contains("javascript") || mime.contains("json") || mime.contains("xml") ? "utf-8" : null, in);
            if (Build.VERSION.SDK_INT >= 21) {
                Map<String, String> h = new HashMap<>();
                h.put("Cache-Control", path.equals("index.html") || path.equals("sw.js") || path.equals("build.json") ? "no-cache" : "max-age=31536000");
                h.put("Access-Control-Allow-Origin", "https://" + HOST);
                if (path.equals("sw.js")) h.put("Service-Worker-Allowed", "/");
                res.setResponseHeaders(h);
            }
            return res;
        } catch (IOException e) {
            return notFound();
        }
    }

    private WebResourceResponse notFound() {
        if (Build.VERSION.SDK_INT >= 21) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
        }
        return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
    }

    private static String mime(String p) {
        String l = p.toLowerCase();
        if (l.endsWith(".html")) return "text/html";
        if (l.endsWith(".js")) return "application/javascript";
        if (l.endsWith(".css")) return "text/css";
        if (l.endsWith(".json")) return "application/json";
        if (l.endsWith(".webmanifest")) return "application/manifest+json";
        if (l.endsWith(".png")) return "image/png";
        if (l.endsWith(".jpg") || l.endsWith(".jpeg")) return "image/jpeg";
        if (l.endsWith(".webp")) return "image/webp";
        if (l.endsWith(".svg")) return "image/svg+xml";
        if (l.endsWith(".ico")) return "image/x-icon";
        if (l.endsWith(".woff2")) return "font/woff2";
        if (l.endsWith(".txt")) return "text/plain";
        if (l.endsWith(".xml")) return "application/xml";
        return "application/octet-stream";
    }

    private boolean isTv() {
        try {
            android.app.UiModeManager ui = (android.app.UiModeManager) getSystemService(Context.UI_MODE_SERVICE);
            if (ui != null && ui.getCurrentModeType() == android.content.res.Configuration.UI_MODE_TYPE_TELEVISION) return true;
            return getPackageManager().hasSystemFeature("android.software.leanback") || getPackageManager().hasSystemFeature("android.hardware.type.television");
        } catch (Throwable t) { return false; }
    }

    private boolean online() {
        try {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            NetworkInfo ni = cm == null ? null : cm.getActiveNetworkInfo();
            return ni != null && ni.isConnected();
        } catch (Throwable t) { return true; }
    }

    private void exitFullscreen() {
        if (fullView == null) return;
        if (web == null) { fullView = null; fullCallback = null; return; }
        revealKey = -1;
        root.removeView(fullView);
        fullView = null;
        if (fullCallback != null) fullCallback.onCustomViewHidden();
        fullCallback = null;
        web.setVisibility(View.VISIBLE);
        web.requestFocus();
        showPointerAgain();                                     // en el modal normal el puntero se ve siempre
        hideSystemUi();
    }

    /**
     * 60 / 120 Hz: pide al televisor el modo de MAYOR frecuencia con la misma resolución (p. ej. 120 Hz si el panel lo tiene; si solo tiene 60 Hz se queda en 60).
     * El WebView dibuja al ritmo de la pantalla (vsync), así el desplazamiento y el foco del mando van a 120 cuadros por segundo donde se pueda.
     */
    private void preferHighestRefreshRate() {
        if (Build.VERSION.SDK_INT < 23) return;
        if (getPackageManager().hasSystemFeature("android.software.leanback")) return;   // TV: cambiar de modo apaga la pantalla unos segundos
        try {
            android.view.Display d = getWindowManager().getDefaultDisplay();
            android.view.Display.Mode cur = d.getMode(), best = cur;
            for (android.view.Display.Mode m : d.getSupportedModes()) {
                if (m.getPhysicalWidth() == cur.getPhysicalWidth() && m.getPhysicalHeight() == cur.getPhysicalHeight() && m.getRefreshRate() > best.getRefreshRate() + 0.5f) best = m;
            }
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.preferredDisplayModeId = best.getModeId();
            lp.preferredRefreshRate = best.getRefreshRate();
            getWindow().setAttributes(lp);
        } catch (Throwable ignored) { }
    }

    private void hideSystemUi() {
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    /** ATRÁS del mando: primero sale de la pantalla completa; luego la app cierra lo abierto (window.tcHandleBack); en Inicio, dos veces para salir. */
    @Override
    public void onBackPressed() {
        if (fullView != null) { exitFullscreen(); return; }
        if (web == null) { finish(); return; }
        web.evaluateJavascript("(window.tcHandleBack && window.tcHandleBack()) ? '1' : '0'", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String v) {
                if (v != null && v.contains("1")) return;
                long now = System.currentTimeMillis();
                if (now - lastBack < 2200) { finish(); return; }
                lastBack = now;
                Toast.makeText(MainActivity.this, "Pulsa Atrás otra vez para salir", Toast.LENGTH_SHORT).show();
            }
        });
    }

    /** Teclas de algunos mandos que no llegan como «Atrás» (Escape / B de mandos de juego) */
    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        int k = e.getKeyCode();
        if (remoteKey(e)) return true;
        if (pointerOn && pointerKey(e)) { schedulePointerIdle(); return true; }
        if (k == KeyEvent.KEYCODE_SEARCH) {                            // botón de búsqueda/voz de algunos mandos: búsqueda por voz de la app
            if (e.getAction() == KeyEvent.ACTION_UP) startVoice(null);
            return true;
        }
        if ((k == KeyEvent.KEYCODE_ESCAPE || k == KeyEvent.KEYCODE_BUTTON_B) && fullView == null) {
            if (e.getAction() == KeyEvent.ACTION_UP) onBackPressed();
            return true;
        }
        return super.dispatchKeyEvent(e);
    }

    // ---------- Enlaces externos, archivos y descargas (14 dic 2026: QA-10, QA-11, QA-12) ----------
    static boolean trustedExternal(Uri u) {
        String h = u == null ? null : u.getHost();
        if (h == null || !"https".equalsIgnoreCase(u.getScheme())) return false;
        h = h.toLowerCase(java.util.Locale.ROOT);
        for (String t : TRUSTED) if (h.equals(t)) return true;
        return false;
    }

    /** Abre el enlace en el navegador del sistema (en algunas TV no hay ninguno: se avisa). */
    void openExternal(Uri u) {
        try {
            android.content.Intent i = new android.content.Intent(android.content.Intent.ACTION_VIEW, u);
            i.addCategory(android.content.Intent.CATEGORY_BROWSABLE);
            i.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (Throwable t) {
            Toast.makeText(this, "No hay navegador en este equipo para abrir " + u.getHost(), Toast.LENGTH_LONG).show();
        }
    }

    /** Página principal: captura los <a download> con blob:/data: (el WebView de Android no los descarga solo) y los pasa a TatoNative.saveFile.
     *  Los blob: se leen con FileReader desde el objeto Blob (fetch(blob:) lo bloquearía la CSP de la página: connect-src no incluye blob:). */
    static final String DOWNLOAD_SHIM = "(function(){if(window.__tcDl)return;window.__tcDl=1;var M={};"
            + "try{var c=URL.createObjectURL,r=URL.revokeObjectURL;URL.createObjectURL=function(b){var u=c.apply(URL,arguments);try{if(b&&typeof Blob!=='undefined'&&b instanceof Blob)M[u]=b}catch(e){}return u};"
            + "URL.revokeObjectURL=function(u){setTimeout(function(){delete M[u]},5000);return r.apply(URL,arguments)}}catch(e){}"
            + "function send(n,m,b){try{if(window.TatoNative&&TatoNative.saveFile)TatoNative.saveFile(window.__tcNT||'',String(n||''),String(m||''),b)}catch(e){}}"
            + "function fromBlob(b,n){try{var f=new FileReader();f.onload=function(){var s=String(f.result||'');send(n,b.type,s.slice(s.indexOf(',')+1))};f.readAsDataURL(b)}catch(e){}}"
            + "window.__tcSaveBlobUrl=function(u,n){var b=M[u];if(b){fromBlob(b,n);return 1}return 0};"
            + "document.addEventListener('click',function(e){var a=e.target;while(a&&a.nodeName!=='A')a=a.parentNode;"
            + "if(!a||!a.hasAttribute||!a.hasAttribute('download'))return;var h=a.getAttribute('href')||'',n=a.getAttribute('download')||'';"
            + "if(h.indexOf('data:')===0){var i=h.indexOf(','),meta=h.slice(5,i);if(i<0)return;e.preventDefault();"
            + "if(meta.indexOf(';base64')<0){try{send(n,meta.split(';')[0],btoa(unescape(encodeURIComponent(decodeURIComponent(h.slice(i+1))))))}catch(x){}}"
            + "else send(n,meta.split(';')[0],h.slice(i+1));}"
            + "else if(h.indexOf('blob:')===0&&M[h]){e.preventDefault();fromBlob(M[h],n)}},true)})();";

    static String safeName(String n) {
        String s = n == null ? "" : n.replaceAll("[^\\w.\\- ]+", "_").replaceAll("^[.\\s]+", "").trim();
        if (s.length() > 80) s = s.substring(s.length() - 80);
        return s.isEmpty() ? "tatocine" : s;
    }

    static String safeMime(String m, String name) {
        String l = m == null ? "" : m.toLowerCase(java.util.Locale.ROOT).trim();
        if (l.equals("application/json") || l.equals("image/png") || l.equals("image/jpeg") || l.equals("image/webp") || l.equals("text/plain")) return l;
        String n = name.toLowerCase(java.util.Locale.ROOT);
        if (n.endsWith(".json")) return "application/json";
        if (n.endsWith(".png")) return "image/png";
        if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
        return "application/octet-stream";
    }

    void enqueueSave(String name, String mime, byte[] data) {
        if (saveQueue.size() >= 12) return;                    // nunca una cola sin fin de ventanas «Guardar»
        saveQueue.add(new Object[] { name, mime, data });
        if (saving == null) nextSave();
    }

    private void nextSave() {
        saving = saveQueue.poll();
        if (saving == null) return;
        android.content.Intent i = new android.content.Intent(android.content.Intent.ACTION_CREATE_DOCUMENT);
        i.addCategory(android.content.Intent.CATEGORY_OPENABLE);
        i.setType((String) saving[1]);
        i.putExtra(android.content.Intent.EXTRA_TITLE, (String) saving[0]);
        try {
            ownActivity = true;
            startActivityForResult(i, REQ_SAVE);
        } catch (Throwable t) {                                 // sin ventana «Guardar» (algunas TV): directo a Descargas
            ownActivity = false;
            String where = saveToDownloads((String) saving[0], (String) saving[1], (byte[]) saving[2]);
            Toast.makeText(this, where != null ? "Guardado en " + where : "No se pudo guardar el archivo", Toast.LENGTH_LONG).show();
            saving = null;
            nextSave();
        }
    }

    /** Respaldo sin selector: Descargas (Android 10+, MediaStore) o la carpeta de la app. Devuelve dónde quedó o null. */
    private String saveToDownloads(String name, String mime, byte[] data) {
        java.io.OutputStream out = null;
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                android.content.ContentValues v = new android.content.ContentValues();
                v.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, name);
                v.put(android.provider.MediaStore.MediaColumns.MIME_TYPE, mime);
                v.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH, android.os.Environment.DIRECTORY_DOWNLOADS);
                Uri u = getContentResolver().insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (u == null) return null;
                out = getContentResolver().openOutputStream(u);
                if (out == null) return null;
                out.write(data);
                return "Descargas/" + name;
            }
            java.io.File d = getExternalFilesDir(android.os.Environment.DIRECTORY_DOWNLOADS);
            if (d == null) return null;
            if (!d.exists() && !d.mkdirs()) return null;
            java.io.File f = new java.io.File(d, name);
            out = new java.io.FileOutputStream(f);
            out.write(data);
            return f.getPath();
        } catch (Throwable t) {
            return null;
        } finally {
            if (out != null) try { out.close(); } catch (Throwable ignored) { }
        }
    }

    /** QA-12: el motor del WebView se cayó varias veces seguidas: pantalla de error con «Reintentar» (sin bucle infinito). */
    private void showCrashScreen() {
        try {
            root.removeAllViews();
            android.widget.LinearLayout box = new android.widget.LinearLayout(this);
            box.setOrientation(android.widget.LinearLayout.VERTICAL);
            box.setGravity(android.view.Gravity.CENTER);
            box.setPadding(48, 48, 48, 48);
            android.widget.TextView msg = new android.widget.TextView(this);
            msg.setText("TatoCine se cerró varias veces por falta de memoria del equipo.\nCierra otras apps y vuelve a intentarlo.");
            msg.setTextColor(Color.WHITE);
            msg.setTextSize(20);
            msg.setGravity(android.view.Gravity.CENTER);
            box.addView(msg);
            android.widget.Button again = new android.widget.Button(this);
            again.setText("Reintentar");
            again.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) {
                    getSharedPreferences("tc", MODE_PRIVATE).edit().remove("crashN").remove("crashT").putBoolean("resume", false).apply();
                    recreate();
                }
            });
            android.widget.LinearLayout.LayoutParams lp = new android.widget.LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.topMargin = 32;
            box.addView(again, lp);
            root.addView(box, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            again.setFocusable(true);
            again.requestFocus();
        } catch (Throwable t) {
            finish();
        }
    }

    /** Puente JS. Todo lo que cambia algo pide el token de la página principal (los reproductores de terceros no lo tienen). */

    /** 7 dic 2026 · Registro COMPACTO de errores (pedido del dueño). Cada error distinto UNA vez con conteo, primera y última vez; máx. 200
     *  (~40 KB). Archivo: /sdcard/Android/data/app.tatocine.tv/files/tatocine-errores.json
     *  Leer:  adb shell cat /sdcard/Android/data/app.tatocine.tv/files/tatocine-errores.json
     *  Lo alimentan: la web (TatoNative.errlog), los cierres nativos de la app y la caída del motor del WebView. */
    static final class ErrLog {
        private static java.io.File file;
        static void init(Context c) {
            try { java.io.File d = c.getExternalFilesDir(null); if (d == null) d = c.getFilesDir(); file = new java.io.File(d, "tatocine-errores.json"); } catch (Exception e) { }
        }
        private static String clip(String s, int n) { s = s == null ? "" : s; return s.length() > n ? s.substring(0, n) : s; }
        static synchronized void add(String src, String msg, String at) {
            if (file == null) return;
            try {
                String m = clip(msg, 300), w = clip(at, 120), key = clip(src, 16) + "|" + m.replaceAll("[0-9]+", "#") + "|" + w.replaceAll(":[0-9]+$", "");
                org.json.JSONArray arr = new org.json.JSONArray();
                if (file.exists() && file.length() < 400000) {
                    java.io.FileInputStream in = new java.io.FileInputStream(file); java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
                    byte[] buf = new byte[8192]; int r; while ((r = in.read(buf)) > 0) bo.write(buf, 0, r); in.close();
                    try { arr = new org.json.JSONArray(bo.toString("UTF-8")); } catch (Exception bad) { arr = new org.json.JSONArray(); }
                }
                long now = System.currentTimeMillis(); boolean found = false;
                for (int i = 0; i < arr.length(); i++) {
                    org.json.JSONObject o = arr.optJSONObject(i); if (o == null || !key.equals(o.optString("key"))) continue;
                    o.put("n", o.optInt("n", 1) + 1); o.put("last", now); found = true; break;
                }
                if (!found) {
                    org.json.JSONObject o = new org.json.JSONObject();
                    o.put("key", key); o.put("src", clip(src, 16)); o.put("msg", m); o.put("at", w); o.put("n", 1); o.put("first", now); o.put("last", now);
                    arr.put(o);
                }
                while (arr.length() > 200) { int old = 0; long t = Long.MAX_VALUE; for (int i = 0; i < arr.length(); i++) { long l = arr.optJSONObject(i).optLong("last"); if (l < t) { t = l; old = i; } } arr.remove(old); }
                java.io.File tmp = new java.io.File(file.getPath() + ".tmp"); java.io.FileOutputStream out = new java.io.FileOutputStream(tmp);
                out.write(arr.toString().getBytes("UTF-8")); out.close(); tmp.renameTo(file);
            } catch (Exception e) { }
        }
    }

    final class NativeBridge {
        /** Registro de errores de la web (ver ErrLog). */
        @android.webkit.JavascriptInterface
        public void errlog(String t, String kind, String msg, String at) {
            if (!ok(t)) return;
            ErrLog.add("web:" + (kind == null ? "" : kind), msg, at);
        }

        private boolean ok(String t) { return t != null && token.equals(t); }

        @android.webkit.JavascriptInterface
        public void showKeyboard(String t) {
            if (!ok(t)) return;
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    android.view.inputmethod.InputMethodManager imm = (android.view.inputmethod.InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
                    if (web == null) return;
                    if (!web.hasFocus()) web.requestFocus();      // si ya tiene el foco NO se pide otra vez: el WebView lo tomaría como «entrar desde arriba» y movería el foco al menú
                    if (imm != null) imm.showSoftInput(web, android.view.inputmethod.InputMethodManager.SHOW_IMPLICIT);
                }
            });
        }

        /** Puntero virtual (reproductor): fx/fy = posición inicial en fracción de la pantalla. */
        @android.webkit.JavascriptInterface
        public void setPointer(String t, final boolean on, final double fx, final double fy) {
            if (!ok(t)) return;
            runOnUiThread(new Runnable() { @Override public void run() { MainActivity.this.setPointer(on, (float) fx, (float) fy); } });
        }

        /** Modo del control en el reproductor (1 puntero · 2 video · 3 panel). back = el puntero vuelve solo al video. */
        @android.webkit.JavascriptInterface
        public void playerMode(String t, final int m, final double fx, final double fy, final boolean back) {
            if (!ok(t) || m < 1 || m > 3) return;
            runOnUiThread(new Runnable() { @Override public void run() {
                pointerOn = false;                                // así toma la posición nueva aunque el puntero ya estuviera encendido
                MainActivity.this.setPointer(m == 1, (float) fx, (float) fy);
                playerMode = m; pointerReturns = back; playerOpen = true;
                if (m == 2) mouseOut();                           // modo video: el ratón sale del reproductor y este oculta sus controles
                schedulePointerIdle();
                if (m == 3 && web != null && fullView == null) web.requestFocus();
            } });
        }

        /** Un clic en ese punto (fracción de la pantalla): el primer «play» que algunos reproductores exigen. */
        @android.webkit.JavascriptInterface
        public void clickAt(String t, final double fx, final double fy) {
            if (!ok(t)) return;
            runOnUiThread(new Runnable() { @Override public void run() {
                if (downPending || root == null) return;
                px = clamp((float) fx, 0.02f, 0.98f) * root.getWidth(); py = clamp((float) fy, 0.02f, 0.98f) * root.getHeight();
                px += 1f; hover(); px -= 1f; hover();
                root.postDelayed(new Runnable() { @Override public void run() { touch(MotionEvent.ACTION_DOWN); } }, 80);
                root.postDelayed(new Runnable() { @Override public void run() { touch(MotionEvent.ACTION_UP); } }, 150);
            } });
        }

        /** ¿Hay reconocimiento de voz del sistema (Google TV: el micrófono del mando)? No cambia nada: no pide token. */
        @android.webkit.JavascriptInterface
        public boolean hasVoice() { return voiceAvailable(); }

        /** URL del reproductor que la página va a cargar: SOLO ese documento recibe el estilo sin animaciones (playerDocument) */
        @android.webkit.JavascriptInterface
        public void playerUrl(String t, String url) {
            if (!ok(t) || url == null || !url.startsWith("https://")) return;
            playerUrl = url;
            playerOpen = isTv();
            allowAds = adsConsent && adsHost(url);
        }

        /** La persona aceptó (o retiró) ver los anuncios de los reproductores que los exigen. */
        @android.webkit.JavascriptInterface
        public void adsConsent(String t, boolean on) {
            if (!ok(t)) return;
            adsConsent = on;
            if (!on) allowAds = false;
        }

        @android.webkit.JavascriptInterface
        public void voiceStop(String t) {
            if (!ok(t)) return;
            runOnUiThread(new Runnable() { @Override public void run() { stopVoice(); } });
        }

        /** 8 dic 2026: cancela la escucha SIN entregar resultado (al abrir las recomendaciones de la IA el micrófono se apaga del todo). */
        @android.webkit.JavascriptInterface
        public void voiceCancel(String t) {
            if (!ok(t)) return;
            runOnUiThread(new Runnable() { @Override public void run() { stopRecognizer(); } });
        }

        /** VIM (vimeos, 30 nov 2026): busca la película en hackstore.is y devuelve su reproductor de vimeos a window.__tcHsDone(id, url).
         *  Solo la página principal (token). Corre en otro hilo: nunca traba la interfaz. */
        @android.webkit.JavascriptInterface
        public void hsVimeos(String t, final int id, final String json) {
            if (!ok(t) || json == null || json.length() > 4000) return;
            new Thread(new Runnable() { @Override public void run() {
                String u = "";
                try { u = Vimeos.find(new org.json.JSONObject(json)); } catch (Throwable e) { u = ""; }
                final String js = "window.__tcHsDone&&window.__tcHsDone(" + id + "," + org.json.JSONObject.quote(u == null ? "" : u) + ");";
                runOnUiThread(new Runnable() { @Override public void run() { try { web.evaluateJavascript(js, null); } catch (Throwable e) { } } });
            } }, "tc-vimeos").start();
        }

        /** 14 dic 2026 (QA-10): guarda un archivo que la página quiere descargar (copia de seguridad, diagnóstico, imágenes). Solo la página
         *  principal (token). La persona elige dónde guardarlo (ventana «Guardar» del sistema); si el equipo no la tiene, va a Descargas. */
        @android.webkit.JavascriptInterface
        public void saveFile(String t, String name, String mime, String b64) {
            if (!ok(t) || b64 == null || b64.length() > 40 * 1024 * 1024) return;
            final byte[] data;
            try { data = android.util.Base64.decode(b64, android.util.Base64.DEFAULT); } catch (Throwable e) { return; }
            final String n = safeName(name), m = safeMime(mime, n);
            runOnUiThread(new Runnable() { @Override public void run() { enqueueSave(n, m, data); } });
        }

        @android.webkit.JavascriptInterface
        public void voiceSearch(String t, final String lang) {
            if (!ok(t)) return;
            runOnUiThread(new Runnable() { @Override public void run() { startVoice(lang); } });
        }
    }

    // ---------- Puntero virtual (solo en el reproductor) ----------
    /** El vídeo va en un iframe de otro sitio: la página no puede mover el foco dentro de él. El puntero lo dibuja Android encima de todo (también en pantalla completa):
     *  flechas = mover (acelera si se mantiene pulsada; en el borde desplaza), OK = toque en ese punto (llega al iframe como un dedo), Atrás = lo de siempre. */
    void setPointer(boolean on, float fx, float fy) {
        if (pointer == null) return;
        if (on && !pointerOn) {
            int w = root.getWidth(), h = root.getHeight();
            px = clamp(fx, 0.02f, 0.98f) * (w > 0 ? w : 1920);
            py = clamp(fy, 0.02f, 0.98f) * (h > 0 ? h : 1080);
        }
        playerMode = on ? 1 : 0;                                  // playerMode() lo ajusta después a 2 (video) o 3 (panel)
        pointerReturns = false;
        if (!on) playerOpen = false;
        root.removeCallbacks(pointerIdle);
        pointerOn = on;
        pointerHidden = false;
        revealKey = -1;
        root.removeCallbacks(hidePointer);
        pointer.setVisibility(on ? View.VISIBLE : View.GONE);
        pointer.bringToFront();
        placePointer();
        if (on) hover();
    }

    /** El puntero es una vista del tamaño de la flecha que solo se DESPLAZA (translation: la GPU la mueve sin redibujar). Antes era una capa de pantalla
     *  completa que se volvía a dibujar entera en cada pulsación de flecha. */
    private void placePointer() {
        int h = root.getHeight() > 0 ? root.getHeight() : 1080, size = Math.round(h * 0.034f * 1.3f) + 12;
        ViewGroup.LayoutParams lp = pointer.getLayoutParams();
        if (lp != null && (lp.width != size || lp.height != size)) { lp.width = size; lp.height = size; pointer.setLayoutParams(lp); pointer.invalidate(); }
        pointer.setTranslationX(px);
        pointer.setTranslationY(py);
    }

    private static float clamp(float v, float a, float b) { return v < a ? a : (v > b ? b : v); }

    /** true si la tecla la usó el puntero */
    private boolean pointerKey(KeyEvent e) {
        int k = e.getKeyCode(), a = e.getAction();
        boolean nav = k == KeyEvent.KEYCODE_DPAD_LEFT || k == KeyEvent.KEYCODE_DPAD_RIGHT || k == KeyEvent.KEYCODE_DPAD_UP || k == KeyEvent.KEYCODE_DPAD_DOWN
                || k == KeyEvent.KEYCODE_DPAD_CENTER || k == KeyEvent.KEYCODE_ENTER || k == KeyEvent.KEYCODE_NUMPAD_ENTER || k == KeyEvent.KEYCODE_BUTTON_A;
        if (!nav) return false;
        if (revealKey == k) {                                   // resto de la pulsación que solo mostró el puntero
            if (a == KeyEvent.ACTION_UP) revealKey = -1;
            return true;
        }
        if (pointerHidden && a == KeyEvent.ACTION_DOWN) {
            showPointerAgain();
            hover();
            revealKey = k;
            lastMove = android.os.SystemClock.uptimeMillis();
            schedulePointerHide();
            return true;
        }
        schedulePointerHide();
        boolean ok = k == KeyEvent.KEYCODE_DPAD_CENTER || k == KeyEvent.KEYCODE_ENTER || k == KeyEvent.KEYCODE_NUMPAD_ENTER || k == KeyEvent.KEYCODE_BUTTON_A;
        if (ok) {
            if (a == KeyEvent.ACTION_DOWN && e.getRepeatCount() == 0) {
                long now = android.os.SystemClock.uptimeMillis();
                if (now - lastMove > 1500) {                  // controles del reproductor ocultos: el primer clic solo los mostraba
                    px += 1f; hover(); px -= 1f; hover();     // micro-movimiento: Chromium no avisa «mousemove» si el ratón no se movió
                    downPending = true; upPending = false;
                    root.postDelayed(new Runnable() {
                        @Override
                        public void run() {
                            downPending = false;
                            touch(MotionEvent.ACTION_DOWN);
                            if (upPending) { upPending = false; touch(MotionEvent.ACTION_UP); }
                        }
                    }, 450);                                      // los reproductores (Plyr…) tardan ~0,4 s en mostrar sus controles
                } else touch(MotionEvent.ACTION_DOWN);
                lastMove = now;
            } else if (a == KeyEvent.ACTION_UP) {
                if (downPending) upPending = true;
                else touch(MotionEvent.ACTION_UP);
            }
            return true;
        }
        int dx = 0, dy = 0;
        if (k == KeyEvent.KEYCODE_DPAD_LEFT) dx = -1;
        else if (k == KeyEvent.KEYCODE_DPAD_RIGHT) dx = 1;
        else if (k == KeyEvent.KEYCODE_DPAD_UP) dy = -1;
        else if (k == KeyEvent.KEYCODE_DPAD_DOWN) dy = 1;
        else return false;
        if (a != KeyEvent.ACTION_DOWN) return true;
        int w = root.getWidth(), h = root.getHeight();
        float step = h * (0.015f + Math.min(e.getRepeatCount(), 15) * 0.005f);       // 1,5 % de la altura por pulsación (preciso para botones pequeños) y acelera hasta 9 % manteniendo pulsado
        float nx = px + dx * step, ny = py + dy * step, m = 2f;
        if (dy != 0 && (ny < m || ny > h - m)) scroll(dy);                             // en el borde: desplaza la página o el panel
        if (dx != 0 && (nx < m || nx > w - m)) scroll(0, dx);
        px = clamp(nx, m, w - m);
        py = clamp(ny, m, h - m);
        placePointer();
        hover();
        lastMove = android.os.SystemClock.uptimeMillis();
        return true;
    }

    private MotionEvent pointerEvent(int action, int source, int toolType) { return pointerEvent(action, source, toolType, 0); }

    private MotionEvent pointerEvent(int action, int source, int toolType, int buttons) {
        long now = android.os.SystemClock.uptimeMillis();
        MotionEvent.PointerProperties[] pp = { new MotionEvent.PointerProperties() };
        pp[0].id = 0;
        pp[0].toolType = toolType;
        MotionEvent.PointerCoords[] pc = { new MotionEvent.PointerCoords() };
        pc[0].x = px;
        pc[0].y = py;
        pc[0].pressure = 1f;
        pc[0].size = 1f;
        long down = action == MotionEvent.ACTION_DOWN ? now : (touchDown > 0 ? touchDown : now);
        if (action == MotionEvent.ACTION_DOWN) touchDown = now;
        return MotionEvent.obtain(down, now, action, 1, pp, pc, 0, buttons, 1f, 1f, 0, 0, source, 0);
    }

    private static java.lang.reflect.Method setActionButton;
    private static boolean actionButtonTried, mouseOk = true;

    /** MotionEvent.setActionButton no es público: sin él Chromium descarta el BUTTON_PRESS. Si el sistema no lo deja usar, se vuelve al toque de dedo. */
    private static boolean withButton(MotionEvent ev) {
        if (Build.VERSION.SDK_INT < 23) return false;
        try {
            if (!actionButtonTried) { actionButtonTried = true; setActionButton = MotionEvent.class.getMethod("setActionButton", int.class); }
            if (setActionButton == null) return false;
            setActionButton.invoke(ev, MotionEvent.BUTTON_PRIMARY);
            return true;
        } catch (Throwable t) { setActionButton = null; return false; }
    }

    private void generic(int action, int buttons) {
        MotionEvent ev = pointerEvent(action, android.view.InputDevice.SOURCE_MOUSE, MotionEvent.TOOL_TYPE_MOUSE, buttons);
        root.dispatchGenericMotionEvent(ev);
        ev.recycle();
    }

    /** OK = clic en el punto del puntero, con la MISMA secuencia que un ratón real (salir del hover → bajar → pulsar botón → soltar → subir → hover). Es un clic de
     *  RATÓN y no un toque: con un toque, muchos reproductores solo muestran u ocultan sus controles y el botón (pantalla completa, pausa…) no se pulsaba.
     *  Si el sistema no permite marcar el botón del ratón, se usa el toque de dedo de siempre. */
    private void touch(int action) {
        int src = android.view.InputDevice.SOURCE_MOUSE, tool = MotionEvent.TOOL_TYPE_MOUSE;
        if (mouseOk) {
            if (action == MotionEvent.ACTION_DOWN) {
                MotionEvent press = pointerEvent(MotionEvent.ACTION_BUTTON_PRESS, src, tool, MotionEvent.BUTTON_PRIMARY);
                if (withButton(press)) {
                    generic(MotionEvent.ACTION_HOVER_EXIT, 0);
                    MotionEvent down = pointerEvent(MotionEvent.ACTION_DOWN, src, tool, MotionEvent.BUTTON_PRIMARY);
                    root.dispatchTouchEvent(down);
                    down.recycle();
                    root.dispatchTouchEvent(press);            // Chromium toma BUTTON_PRESS/RELEASE del flujo táctil del ratón (por la vía genérica lo ignoraba)
                    press.recycle();
                    return;
                }
                press.recycle();
                mouseOk = false;                                    // sin setActionButton: toque de dedo
            } else {
                MotionEvent rel = pointerEvent(MotionEvent.ACTION_BUTTON_RELEASE, src, tool, 0);
                withButton(rel);
                root.dispatchTouchEvent(rel);
                rel.recycle();
                MotionEvent up = pointerEvent(MotionEvent.ACTION_UP, src, tool, 0);
                root.dispatchTouchEvent(up);
                up.recycle();
                touchDown = 0;
                generic(MotionEvent.ACTION_HOVER_ENTER, 0);
                hover();
                return;
            }
        }
        MotionEvent ev = pointerEvent(action, android.view.InputDevice.SOURCE_TOUCHSCREEN, MotionEvent.TOOL_TYPE_FINGER);
        root.dispatchTouchEvent(ev);
        ev.recycle();
        if (action == MotionEvent.ACTION_UP) touchDown = 0;
    }

    /** Ratón «encima»: muchos reproductores muestran sus controles al mover el ratón */
    private void hover() {
        MotionEvent ev = pointerEvent(MotionEvent.ACTION_HOVER_MOVE, android.view.InputDevice.SOURCE_MOUSE, MotionEvent.TOOL_TYPE_MOUSE);
        root.dispatchGenericMotionEvent(ev);
        ev.recycle();
    }

    private void scroll(int dy) { scroll(dy, 0); }

    private void scroll(int dy, int dx) {
        MotionEvent.PointerCoords pc = new MotionEvent.PointerCoords();
        pc.x = px; pc.y = py;
        pc.setAxisValue(MotionEvent.AXIS_VSCROLL, -dy);
        pc.setAxisValue(MotionEvent.AXIS_HSCROLL, dx);
        MotionEvent.PointerProperties pp = new MotionEvent.PointerProperties();
        pp.id = 0; pp.toolType = MotionEvent.TOOL_TYPE_MOUSE;
        long now = android.os.SystemClock.uptimeMillis();
        MotionEvent s = MotionEvent.obtain(now, now, MotionEvent.ACTION_SCROLL, 1, new MotionEvent.PointerProperties[] { pp }, new MotionEvent.PointerCoords[] { pc }, 0, 0, 1f, 1f, 0, 0, android.view.InputDevice.SOURCE_MOUSE, 0);
        root.dispatchGenericMotionEvent(s);
        s.recycle();
    }

    /** Flecha blanca con borde negro y sombra, del tamaño de un puntero de TV (3,4 % de la altura). */
    final class PointerView extends View {
        private final android.graphics.Paint fill = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
        private final android.graphics.Paint edge = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
        private final android.graphics.Path path = new android.graphics.Path();
        private float built = -1;

        PointerView(Context c) {
            super(c);
            setClickable(false);
            setFocusable(false);
            fill.setColor(Color.WHITE);
            fill.setStyle(android.graphics.Paint.Style.FILL);
            fill.setShadowLayer(6f, 2f, 3f, 0x99000000);
            edge.setColor(Color.BLACK);
            edge.setStyle(android.graphics.Paint.Style.STROKE);
            edge.setStrokeJoin(android.graphics.Paint.Join.ROUND);
            setLayerType(View.LAYER_TYPE_SOFTWARE, null);     // la sombra del Paint solo se dibuja en software (es una vista diminuta)
        }

        @Override
        public boolean onTouchEvent(MotionEvent e) { return false; }

        @Override
        protected void onDraw(android.graphics.Canvas c) {
            float s = (getHeight() - 12) / 1.3f;                // la vista mide la flecha (+ margen para la sombra)
            if (s != built) {
                built = s;
                path.reset();
                path.moveTo(0, 0);
                path.lineTo(0, s);
                path.lineTo(s * 0.27f, s * 0.76f);
                path.lineTo(s * 0.46f, s * 1.16f);
                path.lineTo(s * 0.62f, s * 1.08f);
                path.lineTo(s * 0.43f, s * 0.70f);
                path.lineTo(s * 0.78f, s * 0.70f);
                path.close();
                edge.setStrokeWidth(Math.max(2f, s * 0.08f));
            }
            c.save();
            c.translate(2, 2);
            c.drawPath(path, fill);
            c.drawPath(path, edge);
            c.restore();
        }
    }

    // ---------- Búsqueda por voz con el micrófono del mando (reconocimiento de Google TV) ----------
    private boolean voiceAvailable() {
        try {
            return !getPackageManager().queryIntentActivities(new android.content.Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH), 0).isEmpty();
        } catch (Throwable t) { return false; }
    }

    // La TV no tiene micrófono propio: el audio llega por el micrófono del mando y solo lo sabe abrir el servicio de voz de Google TV (katniss).
    // Se usa ese servicio DENTRO de la app (SpeechRecognizer): pide el permiso de micrófono la primera vez, el texto aparece en el buscador mientras se habla
    // (resultados parciales) y al terminar se busca. Antes se abría la ventana de voz de Google como actividad y no devolvía el texto a la app.
    private android.speech.SpeechRecognizer recognizer;
    private String voiceLang = "es-419";
    private boolean voiceFallbackTried, busyRetried;
    static final int REQ_MIC = 42;

    void startVoice(String lang) {
        voiceLang = lang != null && lang.startsWith("en") ? "en-US" : "es-419";
        voiceFallbackTried = false; busyRetried = false;
        if (Build.VERSION.SDK_INT >= 23 && checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[] { android.Manifest.permission.RECORD_AUDIO }, REQ_MIC);   // la ventana de permiso de Android
            return;
        }
        startRecognizer();
    }

    @Override
    public void onRequestPermissionsResult(int req, String[] perms, int[] grants) {
        super.onRequestPermissionsResult(req, perms, grants);
        if (req != REQ_MIC) return;
        if (grants.length > 0 && grants[0] == android.content.pm.PackageManager.PERMISSION_GRANTED) startRecognizer();
        else voiceEvent("denied", null);
    }

    /** Servicio de reconocimiento: el de Google TV (katniss, el que abre el micrófono del mando) o, si no está, el predeterminado del sistema. */
    private android.content.ComponentName recognizerComponent() {
        try {
            android.content.ComponentName other = null;
            for (android.content.pm.ResolveInfo r : getPackageManager().queryIntentServices(new android.content.Intent("android.speech.RecognitionService"), 0)) {
                android.content.ComponentName c = new android.content.ComponentName(r.serviceInfo.packageName, r.serviceInfo.name);
                if (r.serviceInfo.packageName.equals("com.google.android.katniss")) return c;
                if (other == null) other = c;
            }
            return other;
        } catch (Throwable t) { return null; }
    }

    private void startRecognizer() {
        try {
            stopRecognizer();
            if (!android.speech.SpeechRecognizer.isRecognitionAvailable(this)) { startVoiceActivity(); return; }
            android.content.ComponentName comp = recognizerComponent();
            recognizer = comp != null ? android.speech.SpeechRecognizer.createSpeechRecognizer(this, comp) : android.speech.SpeechRecognizer.createSpeechRecognizer(this);
            recognizer.setRecognitionListener(new android.speech.RecognitionListener() {
                @Override public void onReadyForSpeech(Bundle b) { voiceEvent("ready", null); }
                @Override public void onBeginningOfSpeech() { voiceEvent("speech", null); }
                @Override public void onRmsChanged(float v) { }
                @Override public void onBufferReceived(byte[] b) { }
                @Override public void onEndOfSpeech() { voiceEvent("end", null); }
                @Override public void onEvent(int t, Bundle b) { }
                @Override public void onPartialResults(Bundle b) { String t = firstResult(b); if (t != null && t.length() > 0) voiceEvent("partial", t); }
                @Override public void onResults(Bundle b) { String t = firstResult(b); stopRecognizer(); voiceResult(t == null ? "" : t); }
                @Override public void onError(int code) {
                    stopRecognizer();
                    if (code == android.speech.SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) { voiceEvent("denied", null); return; }
                    if (code == android.speech.SpeechRecognizer.ERROR_NO_MATCH || code == android.speech.SpeechRecognizer.ERROR_SPEECH_TIMEOUT) { voiceResult(""); return; }
                    // 8 dic 2026 (TV: «no reconoce bien el micrófono»): el servicio de Google suele decir «ocupado» (8) o «cliente» (5) si se
                    // vuelve a abrir muy rápido tras hablar la IA; antes eso saltaba a la ventana de voz del sistema. Se reintenta una vez en 400 ms.
                    if ((code == android.speech.SpeechRecognizer.ERROR_RECOGNIZER_BUSY || code == android.speech.SpeechRecognizer.ERROR_CLIENT) && !busyRetried) {
                        busyRetried = true; if (web == null) return; web.postDelayed(new Runnable() { @Override public void run() { startRecognizer(); } }, 400); return;
                    }
                    if (!voiceFallbackTried) { voiceFallbackTried = true; startVoiceActivity(); return; }   // el servicio falló: ventana de voz del sistema
                    voiceEvent("error", String.valueOf(code));
                }
            });
            android.content.Intent i = new android.content.Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            i.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL, android.speech.RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            i.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE, voiceLang);
            i.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, voiceLang);
            i.putExtra(android.speech.RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            i.putExtra(android.speech.RecognizerIntent.EXTRA_MAX_RESULTS, 1);
            i.putExtra(android.speech.RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName());
            // 8 dic 2026: más paciencia con las pausas («quiero ver… eh… una de risa») antes de cortar
            i.putExtra(android.speech.RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1800L);
            i.putExtra(android.speech.RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1400L);
            recognizer.startListening(i);
        } catch (Throwable t) {
            stopRecognizer();
            startVoiceActivity();
        }
    }

    void stopVoice() {
        try { if (recognizer != null) recognizer.stopListening(); } catch (Throwable ignored) { }
    }

    private void stopRecognizer() {
        try { if (recognizer != null) { recognizer.cancel(); recognizer.destroy(); } } catch (Throwable ignored) { }
        recognizer = null;
    }

    private static String firstResult(Bundle b) {
        if (b == null) return null;
        java.util.ArrayList<String> r = b.getStringArrayList(android.speech.SpeechRecognizer.RESULTS_RECOGNITION);
        return r != null && !r.isEmpty() ? r.get(0) : null;
    }

    /** Estado de la voz para la página: ready (escuchando), speech, partial (texto parcial), end, denied (sin permiso), error */
    private void voiceEvent(String type, String text) {
        if (web == null) return;
        web.evaluateJavascript("window.tcNativeVoiceEvent && window.tcNativeVoiceEvent(" + org.json.JSONObject.quote(type) + "," + (text == null ? "null" : org.json.JSONObject.quote(text)) + ");", null);
    }

    /** Respaldo: la ventana de voz del sistema (si el servicio de reconocimiento no está o falla) */
    void startVoiceActivity() {
        android.content.Intent i = new android.content.Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL, android.speech.RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE, voiceLang);
        i.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, voiceLang);
        i.putExtra(android.speech.RecognizerIntent.EXTRA_PROMPT, voiceLang.startsWith("en") ? "What do you want to watch?" : "¿Qué quieres ver?");
        i.putExtra(android.speech.RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        try {
            String pick = null;
            for (android.content.pm.ResolveInfo r : getPackageManager().queryIntentActivities(i, 0)) {
                String pkg = r.activityInfo.packageName;
                if (pkg.equals("com.google.android.katniss")) { pick = pkg; break; }
                if (pick == null && pkg.equals("com.google.android.googlequicksearchbox")) pick = pkg;
                if (pick == null && !pkg.equals("com.google.android.tts")) pick = pkg;
            }
            if (pick != null) i.setPackage(pick);
        } catch (Throwable ignored) { }
        try {
            ownActivity = true;                                  // QA-35/n.º 13: la página no se vacía mientras está la ventana de voz
            startActivityForResult(i, REQ_VOICE);
        } catch (Throwable t) {
            ownActivity = false;
            voiceResult(null);
        }
    }

    private void voiceResult(String text) {
        if (web == null) return;
        web.evaluateJavascript("window.tcNativeVoice && window.tcNativeVoice(" + (text == null ? "null" : org.json.JSONObject.quote(text)) + ");", null);
    }

    @Override
    protected void onActivityResult(int req, int res, android.content.Intent data) {
        super.onActivityResult(req, res, data);
        if (req == REQ_FILE) {
            ownActivity = false;
            ValueCallback<Uri[]> cb = fileCallback;
            fileCallback = null;
            if (cb != null) {
                Uri[] r = null;
                try { r = WebChromeClient.FileChooserParams.parseResult(res, data); } catch (Throwable ignored) { }
                try { cb.onReceiveValue(r); } catch (Throwable ignored) { }
            }
            return;
        }
        if (req == REQ_SAVE) {
            ownActivity = false;
            Object[] job = saving;
            saving = null;
            if (job != null && res == RESULT_OK && data != null && data.getData() != null) {
                java.io.OutputStream out = null;
                boolean ok = false;
                try { out = getContentResolver().openOutputStream(data.getData(), "w"); if (out != null) { out.write((byte[]) job[2]); ok = true; } }
                catch (Throwable ignored) { }
                finally { if (out != null) try { out.close(); } catch (Throwable ignored) { } }
                Toast.makeText(this, ok ? "Archivo guardado" : "No se pudo guardar el archivo", Toast.LENGTH_SHORT).show();
            }
            nextSave();
            return;
        }
        if (req != REQ_VOICE) return;
        ownActivity = false;
        String text = null;
        if (res == RESULT_OK && data != null) {
            java.util.ArrayList<String> r = data.getStringArrayListExtra(android.speech.RecognizerIntent.EXTRA_RESULTS);
            if (r != null && !r.isEmpty()) text = r.get(0);
            if (text == null && data.getExtras() != null) {          // algunos servicios devuelven el texto con otra clave
                for (String k : data.getExtras().keySet()) {
                    Object v = data.getExtras().get(k);
                    if (v instanceof java.util.ArrayList && !((java.util.ArrayList<?>) v).isEmpty() && ((java.util.ArrayList<?>) v).get(0) instanceof String) { text = (String) ((java.util.ArrayList<?>) v).get(0); break; }
                    if (v instanceof String && k.toLowerCase(java.util.Locale.ROOT).contains("query")) { text = (String) v; break; }
                }
            }
        }
        voiceResult(text == null ? "" : text);          // "" = cancelado o no se entendió
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);                  // no se guarda la página: al volver siempre recarga
    }

    /**
     * Al salir de la app (Home, apagar la TV, protector de pantalla, otra app) se DETIENE todo: se cierra el reproductor, se paran video y audio,
     * se apaga el micrófono y la página se cambia por una en blanco (así ningún reproductor de terceros sigue bajando video ni deja procesos en
     * cola en la TV). Al volver: recarga completa (Continuar viendo conserva dónde ibas).
     */
    @Override
    protected void onStart() {
        super.onStart();
        if (stopped && web != null) {
            stopped = false; clearOnLoad = true; web.resumeTimers(); web.onResume();
            android.content.SharedPreferences sp = getSharedPreferences("tc", MODE_PRIVATE);
            long left = sp.getLong("leftWatching", 0), now = System.currentTimeMillis();
            sp.edit().remove("leftWatching").apply();
            web.loadUrl(left > 0 && now >= left && now - left < 30 * 60000 ? START + "?resume=1" : START);   // retoma el título si se salió viéndolo
        }
    }

    @Override
    protected void onStop() {
        allowAds = false; adsConsent = false;                                  // al salir de la app se vuelve a preguntar
        stopRecognizer();
        if (ownActivity && web != null) {
            // 14 dic 2026 (QA-10): ventana propia (selector de archivos, «Guardar», voz del sistema): la página se queda tal cual para recibir el
            // resultado; solo se pausan los vídeos. Al volver no se recarga (stopped sigue en false).
            try { web.evaluateJavascript("try{document.querySelectorAll('video,audio').forEach(function(v){try{v.pause()}catch(e){}})}catch(e){}", null); } catch (Exception e) { }
            getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            super.onStop();
            return;
        }
        stopped = true;
        // 18 dic 2026 (reporte del dueño: «de la nada se cerró la app al estar viendo una película»). El registro de la TV mostró un Inicio (HOME)
        // en plena película, dentro de una ráfaga de teclas del control (13:30:25: → ↓ → ↓ Inicio Atrás CH+ en 250 ms). Al volver, la app recargaba
        // desde la portada y la película se perdía. Ahora, si se estaba viendo algo, al volver (antes de 30 min) se retoma el mismo título.
        if (playerOpen) getSharedPreferences("tc", MODE_PRIVATE).edit().putLong("leftWatching", System.currentTimeMillis()).apply();
        else getSharedPreferences("tc", MODE_PRIVATE).edit().remove("leftWatching").apply();
        if (web != null) {
            try { web.evaluateJavascript("var __tcR=null;try{__tcR=localStorage.getItem('tcResumeV1')}catch(e){}try{if(typeof closePlayer==='function')closePlayer()}catch(e){}try{if(__tcR)localStorage.setItem('tcResumeV1',__tcR)}catch(e){}try{document.querySelectorAll('video,audio').forEach(function(v){try{v.pause();v.removeAttribute('src');v.load()}catch(e){}})}catch(e){}", null); } catch (Exception e) { }
            web.stopLoading();
            // Hotfix 7 dic 2026 («apagué la TV y al volver la app quedó con un zoom enorme»): about:blank no tiene <meta viewport> y el WebView
            // se quedaba con la escala de esa página al recargar TatoCine. La página en blanco ahora lleva la misma escala del 80 % y fondo negro.
            web.loadDataWithBaseURL(null, "<!DOCTYPE html><html><head><meta name=\"viewport\" content=\"width=device-width,initial-scale=0.8,minimum-scale=0.8,maximum-scale=0.8,user-scalable=no\"></head><body style=\"background:#000;margin:0\"></body></html>", "text/html", "utf-8", null);
            web.pauseTimers();
        }
        getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        super.onStop();
    }

    private void unmuteTv() {
        try {
            android.app.UiModeManager ui = (android.app.UiModeManager) getSystemService(UI_MODE_SERVICE);
            if (ui == null || ui.getCurrentModeType() != android.content.res.Configuration.UI_MODE_TYPE_TELEVISION) return;
            android.media.AudioManager am = (android.media.AudioManager) getSystemService(AUDIO_SERVICE);
            if (am == null) return;
            int s = android.media.AudioManager.STREAM_MUSIC;
            if (am.isStreamMute(s)) am.adjustStreamVolume(s, android.media.AudioManager.ADJUST_UNMUTE, 0);
            if (am.getStreamVolume(s) == 0) am.setStreamVolume(s, Math.max(1, am.getStreamMaxVolume(s) / 5), 0);
        } catch (Exception ignored) { }
    }

    @Override
    protected void onResume() {
        super.onResume();
        unmuteTv();
        if (web != null) web.onResume();
        hideSystemUi();
        // La TV no debe apagarse ni poner el protector mientras TatoCine esté en pantalla (onStop quita la bandera; aquí se repone al volver)
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    @Override
    protected void onPause() {
        if (web != null) web.onPause();
        super.onPause();
    }

    /** 5.43: Android avisa que falta RAM → se suelta la caché en memoria del WebView y la página libera sus datos (window.tcLowMemory).
     *  Así el sistema no mata el proceso que dibuja la página a mitad de una película. */
    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (web == null || level < TRIM_MEMORY_RUNNING_LOW) return;
        try {
            web.freeMemory();
            web.evaluateJavascript("window.tcLowMemory&&window.tcLowMemory()", null);
            ErrLog.add("memoria", "onTrimMemory nivel " + level, "MainActivity");
        } catch (Throwable ignored) { }
    }

    @Override
    public void onLowMemory() { super.onLowMemory(); onTrimMemory(TRIM_MEMORY_COMPLETE); }

    /** 5.43: tope de almacenamiento. Si la caché del WebView pasa de 200 MB se vacía (se vuelve a llenar sola con lo que se use). */
    private static long dirSize(java.io.File f, int depth) {
        if (f == null || !f.exists() || depth > 12) return 0;
        if (f.isFile()) return f.length();
        long t = 0; java.io.File[] k = f.listFiles();
        if (k != null) for (java.io.File c : k) t += dirSize(c, depth + 1);
        return t;
    }
    private void guardStorage() {
        new Thread(new Runnable() { @Override public void run() {
            try {
                long sz = dirSize(getCacheDir(), 0);
                if (sz > 200L * 1024 * 1024) runOnUiThread(new Runnable() { @Override public void run() {
                    try { if (web != null) web.clearCache(true); ErrLog.add("almacenamiento", "caché vaciada (" + (sz >> 20) + " MB)", "MainActivity"); } catch (Throwable ignored) { }
                } });
            } catch (Throwable ignored) { }
        } }, "tc-storage").start();
    }

    @Override
    protected void onDestroy() {
        stopRecognizer();
        if (web != null) {
            root.removeAllViews();
            web.destroy();
        }
        super.onDestroy();
    }

    /** hackstore.is → vimeos. La página de cada película tiene botones «vimeos / videoapp» con data-player-src="/play.php?u=…": u es la dirección del
     *  reproductor escondida en capas de base64 + rot13 (una capa de base64 y luego rot13→base64 hasta llegar a «https://»). */
    static final class Vimeos {
        static final String UA = "Mozilla/5.0 (Linux; Android 11; TV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
        static final java.util.regex.Pattern BTN = java.util.regex.Pattern.compile("data-player-src=\"(/play\\.php\\?u=[^\"&]+)[^\"]*\"[^>]*>\\s*([^<]{0,40})");
        static final java.util.regex.Pattern LINK = java.util.regex.Pattern.compile("https://hackstore\\.is/peliculas/([a-z0-9-]+)/");
        static final java.util.regex.Pattern OK = java.util.regex.Pattern.compile("^https://(www\\.)?vimeos\\.net/embed-[a-z0-9]+\\.html$", java.util.regex.Pattern.CASE_INSENSITIVE);

        static String find(org.json.JSONObject q) throws Exception {
            String year = q.optString("year", "");
            org.json.JSONArray ts = q.optJSONArray("titles");
            java.util.List<String> slugs = new java.util.ArrayList<>();
            if (ts != null) for (int i = 0; i < ts.length() && i < 3; i++) {
                String sl = slug(ts.optString(i, ""));
                if (sl.isEmpty()) continue;
                if (!year.isEmpty() && !slugs.contains(sl + "-" + year)) slugs.add(sl + "-" + year);
                if (!slugs.contains(sl)) slugs.add(sl);
            }
            // 1) dirección directa: /peliculas/<título>-<año>/ (así nombra hackstore sus páginas)
            for (String sl : slugs) { String u = fromPage("https://hackstore.is/peliculas/" + sl + "/"); if (u != null) return u; }
            // 2) buscador de hackstore con el título: primer resultado de película que lleve el año
            if (ts != null && ts.length() > 0) {
                String html = get("https://hackstore.is/?s=" + java.net.URLEncoder.encode(ts.optString(0, ""), "UTF-8"));
                if (html != null) {
                    java.util.regex.Matcher m = LINK.matcher(html); java.util.List<String> found = new java.util.ArrayList<>();
                    while (m.find() && found.size() < 8) if (!found.contains(m.group(1))) found.add(m.group(1));
                    for (String f : found) if (year.isEmpty() || f.endsWith("-" + year)) { String u = fromPage("https://hackstore.is/peliculas/" + f + "/"); if (u != null) return u; }
                }
            }
            return "";
        }

        static String fromPage(String url) {
            String html = get(url); if (html == null) return null;
            java.util.regex.Matcher m = BTN.matcher(html);
            while (m.find()) {
                if (!m.group(2).toLowerCase(java.util.Locale.ROOT).contains("vimeos")) continue;
                String u = decode(m.group(1).substring("/play.php?u=".length()));
                if (u != null && OK.matcher(u).matches()) return u;
            }
            return null;
        }

        static String decode(String enc) {
            try {
                String s = new String(android.util.Base64.decode(java.net.URLDecoder.decode(enc, "UTF-8"), android.util.Base64.DEFAULT), "UTF-8");
                for (int i = 0; i < 5 && !s.startsWith("https://"); i++) s = new String(android.util.Base64.decode(rot13(s), android.util.Base64.DEFAULT), "UTF-8");
                return s.startsWith("https://") ? s.trim() : null;
            } catch (Throwable e) { return null; }
        }

        static String rot13(String s) {
            StringBuilder b = new StringBuilder(s.length());
            for (char c : s.toCharArray()) {
                if (c >= 'a' && c <= 'z') c = (char) ('a' + (c - 'a' + 13) % 26);
                else if (c >= 'A' && c <= 'Z') c = (char) ('A' + (c - 'A' + 13) % 26);
                b.append(c);
            }
            return b.toString();
        }

        /** «Spider-Man: Un nuevo día» → «spider-man-un-nuevo-dia» (como los enlaces de WordPress) */
        static String slug(String t) {
            String s = java.text.Normalizer.normalize(t, java.text.Normalizer.Form.NFD).replaceAll("\\p{M}+", "").toLowerCase(java.util.Locale.ROOT);
            s = s.replace("&", " y ").replaceAll("[^a-z0-9]+", "-").replaceAll("^-+|-+$", "");
            return s.length() > 90 ? s.substring(0, 90) : s;
        }

        static String get(String url) {
            java.net.HttpURLConnection c = null;
            try {
                c = (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
                c.setConnectTimeout(6000); c.setReadTimeout(8000); c.setInstanceFollowRedirects(true);
                c.setRequestProperty("User-Agent", UA); c.setRequestProperty("Accept", "text/html");
                if (c.getResponseCode() != 200) return null;
                java.io.InputStream in = c.getInputStream(); java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
                byte[] buf = new byte[16384]; int n, total = 0;
                while ((n = in.read(buf)) > 0 && total < 2_000_000) { out.write(buf, 0, n); total += n; }
                in.close();
                return out.toString("UTF-8");
            } catch (Throwable e) { return null; } finally { if (c != null) c.disconnect(); }
        }
    }
}
