const Y = require("yjs");
console.log("yjs loaded, has Doc:", typeof Y.Doc === "function");

const sync = require("y-protocols/sync");
console.log("sync exports:", Object.keys(sync).join(", "));

const awareness = require("y-protocols/awareness");
console.log("awareness exports:", Object.keys(awareness).join(", "));

const encoding = require("lib0/encoding");
const decoding = require("lib0/decoding");
console.log("lib0 encoding/decoding ok");

// 简单往返测试
const doc = new Y.Doc();
const map = doc.getMap("graph");
map.set("data", "hello");
const update = Y.encodeStateAsUpdate(doc);
console.log("state update length:", update.length);

const doc2 = new Y.Doc();
Y.applyUpdate(doc2, update);
console.log("roundtrip value:", doc2.getMap("graph").get("data"));
console.log("ALL OK");
