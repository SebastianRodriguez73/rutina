// Envía los recordatorios de entrenamiento con Firebase Cloud Messaging.
// Lo ejecuta GitHub Actions. Necesita el secret FIREBASE_SERVICE_ACCOUNT (el JSON de la cuenta de servicio).
//
// GitHub programa en hora UTC y Chile cambia de horario, así que el workflow corre en las dos
// horas UTC posibles y este script decide según la hora de Chile. Un registro en Firestore
// (meta/envios) evita que el mismo aviso salga dos veces el mismo día.
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";

const TZ = "America/Santiago";
const APP_URL = process.env.APP_URL || "./";
const FORCE = (process.env.MOMENTO || "").trim(); // "manana" | "noche" | "" (automático)
const DRY = process.env.DRY_RUN === "1";

const MSG = {
  1: { manana: "Hoy toca Fuerza A: sentadilla, dominadas, flexiones, remo y peso muerto. 4 rondas.", noche: "¿Hiciste la Fuerza A? Marca tus ejercicios y descansa bien." },
  2: { manana: "Hoy toca quema de grasa: EMOM 20 min de swings y burpees, más abdomen.", noche: "¿Cumpliste el EMOM? Si no alcanzaste, todavía hay tiempo para 20 minutos." },
  4: { manana: "Hoy toca Fuerza B: búlgara, dominadas supinas, press, remo y puente.", noche: "¿Hiciste la Fuerza B? Marca lo hecho y a dormir temprano." },
  5: { manana: "Hoy toca HIIT 40/20 + abdomen. Cierra la semana fuerte antes del partido.", noche: "¿Terminaste el HIIT? Mañana descanso y el domingo, partido." },
};

export function chileNow(date = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short", hour: "numeric", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  return {
    weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday),
    hour: Number(parts.hour),
    ymd: `${parts.year}-${parts.month}-${parts.day}`,
  };
}

// Mañana: 8:00 (o 9:00 si GitHub se atrasó). Noche: 21:00 (o 22:00).
export function pickMoment(hour) {
  if (hour === 8 || hour === 9) return "manana";
  if (hour === 21 || hour === 22) return "noche";
  return null;
}

async function main() {
  const now = chileNow();
  const moment = FORCE || pickMoment(now.hour);
  console.log(`Chile: ${now.ymd} día ${now.weekday} ${now.hour}:xx → ${moment || "fuera de horario"}${FORCE ? " (forzado)" : ""}`);
  if (!moment) return;
  const msg = MSG[now.weekday] || (FORCE ? MSG[1] : null);
  if (!msg) return console.log("Hoy no es día de entrenamiento.");

  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error("Falta el secret FIREBASE_SERVICE_ACCOUNT.");
  initializeApp({ credential: cert(JSON.parse(raw)) });
  const db = getFirestore();

  // Evita duplicados: solo un envío por momento y día (salvo pruebas forzadas).
  if (!FORCE) {
    const ref = db.doc("meta/envios");
    const already = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (snap.exists && snap.get(moment) === now.ymd) return true;
      if (!DRY) tx.set(ref, { [moment]: now.ymd, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      return false;
    });
    if (already) return console.log("Ya se envió hoy. Nada que hacer.");
  }

  const snap = await db.collection("tokens").get();
  const tokens = snap.docs.map((d) => d.id);
  console.log(`Teléfonos suscritos: ${tokens.length}`);
  if (tokens.length === 0 || DRY) return;

  const title = moment === "manana" ? "💪 Hoy se entrena" : "🌙 Revisión del día";
  const body = FORCE && !MSG[now.weekday] ? `Prueba de recordatorio: ${msg[moment]}` : msg[moment];
  let ok = 0;
  const dead = [];
  for (let i = 0; i < tokens.length; i += 500) {
    const batch = tokens.slice(i, i + 500);
    const res = await getMessaging().sendEachForMulticast({
      tokens: batch,
      notification: { title, body },
      webpush: {
        notification: { icon: "icon-192.png", badge: "icon-192.png", tag: `rutina-${moment}-${now.ymd}` },
        fcmOptions: { link: APP_URL },
        headers: { TTL: String(moment === "manana" ? 6 * 3600 : 3 * 3600), Urgency: "high" },
      },
    });
    res.responses.forEach((r, j) => {
      if (r.success) ok++;
      else {
        const code = r.error?.code || "";
        console.log(`Falló un envío: ${code}`);
        if (code.includes("registration-token-not-registered") || code.includes("invalid-registration-token")) dead.push(batch[j]);
      }
    });
  }
  await Promise.all(dead.map((t) => db.collection("tokens").doc(t).delete()));
  console.log(`Enviados: ${ok}. Tokens vencidos borrados: ${dead.length}.`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
