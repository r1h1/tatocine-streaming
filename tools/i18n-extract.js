#!/usr/bin/env node
/**
 * TatoCine · tools/i18n-extract.js — junta TODOS los textos en inglés de la interfaz (el inglés es el idioma puente para de/pt/da/tr/ro/pl/zh).
 *  Fuentes: valores de I18N_EXACT e i18nAdd({...}), reglas i18nRule/I18N_RULES (plantillas con $1), segundo argumento literal de L("es", "en"),
 *  propiedades en: "..." de los datos (apps, temporadas, etc.).
 *  Uso: node tools/i18n-extract.js > /ruta/strings.json   ·   node tools/i18n-extract.js --missing js/i18n/lang/de.json  (lo que falta traducir)
 */
var fs = require("fs"), path = require("path");
var ROOT = path.join(__dirname, "..");
function walk(d, out) { fs.readdirSync(d).forEach(function (f) { var p = path.join(d, f); if (fs.statSync(p).isDirectory()) { if (!/vendor|node_modules|lang$/.test(f)) walk(p, out); } else if (/\.js$/.test(f)) out.push(p); }); return out; }
var files = walk(path.join(ROOT, "js"), []);
var STR = '"((?:[^"\\\\\\n]|\\\\.)*)"';
var set = {};
function add(s) { try { s = JSON.parse('"' + s + '"'); } catch (e) { return; } s = s.replace(/\s+/g, " ").trim(); if (s.length < 2 || !/[A-Za-z]/.test(s)) return; set[s] = 1; }
files.forEach(function (f) {
  var src = fs.readFileSync(f, "utf8"), m;
  var reL = new RegExp("\\bL\\(\\s*" + STR + "\\s*,\\s*" + STR, "g");
  while ((m = reL.exec(src))) add(m[2]);
  var reEn = new RegExp("\\ben\\s*:\\s*" + STR, "g");
  while ((m = reEn.exec(src))) add(m[1]);
  // pares "es": "en" dentro de I18N_EXACT / i18nAdd({...})
  var blocks = [];
  var reBlock = /(?:I18N_EXACT\s*=\s*\{|i18nAdd\(\s*\{)/g;
  while ((m = reBlock.exec(src))) {
    var i = m.index + m[0].length, depth = 1, j = i, q = false;
    for (; j < src.length && depth; j++) { var c = src[j]; if (q) { if (c === "\\") j++; else if (c === '"') q = false; } else if (c === '"') q = true; else if (c === "{") depth++; else if (c === "}") depth--; }
    blocks.push(src.slice(i, j));
  }
  blocks.forEach(function (b) { var rp = new RegExp(STR + "\\s*:\\s*" + STR, "g"), k; while ((k = rp.exec(b))) add(k[2]); });
  var reRule = new RegExp("\\[\\s*\\/(?:[^\\/\\\\\\n]|\\\\.)+\\/[gimuy]*\\s*,\\s*" + STR + "\\s*\\]", "g");
  while ((m = reRule.exec(src))) add(m[1]);
  var reRule2 = new RegExp("i18nRule\\(\\s*\\/(?:[^\\/\\\\\\n]|\\\\.)+\\/[gimuy]*\\s*,\\s*" + STR, "g");
  while ((m = reRule2.exec(src))) add(m[1]);
  var reVar = new RegExp("var [A-Z_]+_EN\\s*=\\s*" + STR, "g");
  while ((m = reVar.exec(src))) add(m[1]);
});
var list = Object.keys(set).sort();
var miss = process.argv.indexOf("--missing");
if (miss > 0) { var have = JSON.parse(fs.readFileSync(process.argv[miss + 1], "utf8")); list = list.filter(function (s) { return !(s in have); }); }
process.stdout.write(JSON.stringify(list, null, 0));
