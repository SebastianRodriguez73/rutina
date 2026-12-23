// Recordatorios: pide permiso, obtiene el token de Firebase y lo guarda en Firestore.
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getMessaging, getToken, deleteToken, onMessage, isSupported } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging.js";
import { getFirestore, doc, setDoc, deleteDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const cfg = self.FIREBASE_CONFIG || {};
const configured = cfg.apiKey && !String(cfg.apiKey).includes("PEGAR") && self.FIREBASE_VAPID_KEY && !self.FIREBASE_VAPID_KEY.includes("PEGAR");
const KEY = "rutina-push-token";

let app, messaging, db, swReg;

async function setup() {
  if (!configured) throw new Error("not-configured");
  if (!(await isSupported())) throw new Error("unsupported");
  if (!app) {
    app = initializeApp(cfg);
    messaging = getMessaging(app);
    db = getFirestore(app);
    swReg = await navigator.serviceWorker.register("./firebase-messaging-sw.js", { scope: "./" });
    onMessage(messaging, (p) => {
      const n = p.notification || p.data || {};
      swReg.showNotification(n.title || "Rutina en casa", { body: n.body || "", icon: "./icon-192.png" });
    });
  }
}

function saved() {
  try { return localStorage.getItem(KEY); } catch { return null; }
}
function save(v) {
  try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch {}
}

async function enable() {
  await setup();
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error("denied");
  const token = await getToken(messaging, { vapidKey: self.FIREBASE_VAPID_KEY, serviceWorkerRegistration: swReg });
  if (!token) throw new Error("no-token");
  const old = saved();
  if (old && old !== token) await deleteDoc(doc(db, "tokens", old)).catch(() => {});
  await setDoc(doc(db, "tokens", token), { token, createdAt: serverTimestamp(), ua: navigator.userAgent.slice(0, 200) });
  save(token);
  return true;
}

async function disable() {
  const t = saved();
  try {
    await setup();
    if (t) await deleteDoc(doc(db, "tokens", t)).catch(() => {});
    await deleteToken(messaging).catch(() => {});
  } finally {
    save(null);
  }
  return false;
}

// Al abrir la app, refresca el token si cambió (Firebase lo rota de vez en cuando).
async function refresh() {
  if (!saved() || !configured || Notification.permission !== "granted") return;
  try { await enable(); } catch {}
}

window.RutinaPush = { enable, disable, refresh, isEnabled: () => !!saved(), configured: !!configured };
window.dispatchEvent(new Event("rutina-push-ready"));
refresh();
