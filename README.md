# Rutina en casa

App web para celular con la rutina semanal en casa (pesa rusa 10 kg, barra y 2 elásticos): figuras animadas, videos, temporizador, plan de 8 semanas y recordatorios a las 8:00 y 21:00 los días de entrenamiento.

- **App:** GitHub Pages (archivos estáticos de esta carpeta).
- **Recordatorios:** Firebase Cloud Messaging + Firestore (plan gratuito Spark).
- **Despertador:** GitHub Actions (`.github/workflows/recordatorios.yml`).

## Puesta en marcha

### 1. Firebase (proyecto personal nuevo)
1. Entra a https://console.firebase.google.com → **Agregar proyecto** → nombre `rutina-en-casa`. Google Analytics: no es necesario.
2. **Firestore Database** → Crear base de datos → modo producción → ubicación `southamerica-east1` (São Paulo).
3. En Firestore → pestaña **Reglas**: pega el contenido de `firestore.rules` y publica.
4. **Configuración del proyecto** (engranaje) → **Tus apps** → ícono web `</>` → registra la app (sin Hosting). Copia el objeto `firebaseConfig`.
5. **Configuración del proyecto → Cloud Messaging → Certificados push web → Generar par de claves.** Copia la clave.
6. **Configuración del proyecto → Cuentas de servicio → Generar nueva clave privada.** Se descarga un archivo `.json`. **No lo subas al repo ni lo pegues en un chat.**

### 2. Configurar la app
Pon los valores del paso 4 y 5 en `config.js` (son públicos, no son secretos).

### 3. GitHub
1. Repo → **Settings → Secrets and variables → Actions → New repository secret**
   - Nombre: `FIREBASE_SERVICE_ACCOUNT`
   - Valor: todo el contenido del archivo `.json` del paso 1.6.
2. Repo → **Settings → Pages** → Source: *Deploy from a branch* → `main` / `(root)`.
3. Repo → **Actions** → habilita los workflows si GitHub lo pide.

### 4. En el celular
- **Android (Chrome):** abre la dirección de GitHub Pages → menú ⋮ → *Instalar app*. Luego toca **Activar recordatorios**.
- **iPhone (Safari, iOS 16.4+):** abre la dirección → Compartir → *Agregar a inicio*. Abre la app desde el ícono y toca **Activar recordatorios**.

### Probar un envío
Repo → **Actions → Recordatorios de entrenamiento → Run workflow** → elige `manana` o `noche`. Llega una notificación de prueba a los teléfonos suscritos.

## Notas
- GitHub programa en hora UTC: el workflow corre en las dos horas posibles (verano/invierno de Chile) y el script envía solo cuando en Chile son las 8 o las 21. Firestore guarda qué se envió cada día para no duplicar.
- GitHub a veces atrasa las tareas programadas unos minutos.
- En repos públicos, GitHub pausa los workflows programados si el repo pasa **60 días sin cambios**. Si dejan de llegar avisos, entra a Actions y vuelve a habilitarlo (o haz cualquier commit).
