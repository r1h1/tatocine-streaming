package org.chromium.support_lib_boundary;

/** Mismo nombre y métodos que la interfaz que usa androidx.webkit: el WebView la busca por nombre (ver MainActivity.installRemote). Solo lo que se usa. */
public interface WebViewProviderFactoryBoundaryInterface {
    java.lang.reflect.InvocationHandler createWebView(android.webkit.WebView webview);
    String[] getSupportedFeatures();
}
