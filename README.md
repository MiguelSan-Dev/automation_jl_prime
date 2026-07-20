# LeadSales Export RPA

Automatización con Playwright para solicitar exportación CSV de leads desde LeadSales.

## 📋 Descripción del Proyecto

Este proyecto automatiza la solicitud de exportación CSV de leads desde la plataforma LeadSales mediante Playwright. Es parte de una arquitectura más amplia de integración CRM.

### Arquitectura General

```
┌─────────────────────┐
│  Este Proyecto RPA  │
│   (Playwright)      │
└──────────┬──────────┘
           │ Solicita exportación
           ▼
┌─────────────────────┐
│    LeadSales UI     │
└──────────┬──────────┘
           │ Envía CSV por correo
           ▼
┌─────────────────────┐
│    Gmail            │
└──────────┬──────────┘
           │ Detecta correo con CSV
           ▼
┌─────────────────────┐
│    Zapier           │ ← Parsea, deduplica, envía al CRM
└─────────────────────┘
```

### Qué hace este componente

- ✅ Abre LeadSales con sesión autenticada (storageState)
- ✅ Navega al módulo de leads
- ✅ Solicita exportación CSV desde la UI
- ✅ Confirma modales si aparecen
- ✅ Registra logs detallados
- ✅ Toma screenshots en caso de error
- ✅ Se ejecuta localmente y en GitHub Actions (cron cada 30 min)

### Qué NO hace este componente

- ❌ No accede a Gmail
- ❌ No descarga el CSV
- ❌ No parsea datos de leads
- ❌ No llama al CRM destino
- ❌ No consume APIs internas de LeadSales
- ❌ No hace ingeniería inversa

## 🚀 Instalación Local

### Requisitos

- Node.js 20 o superior
- npm

### Pasos

```bash
# Clonar el repositorio
git clone <repo-url>
cd leadsales-export-rpa

# Instalar dependencias
npm install

# Instalar navegador Chromium
npx playwright install chromium
```

## ⚙️ Configuración

### 1. Crear archivo `.env`

Copia el archivo de ejemplo y ajusta los valores:

```bash
cp .env.example .env
```

Edita `.env` con tus valores reales:

```env
LEADSALES_LOGIN_URL=https://app.leadsales.io/login
LEADSALES_LEADS_URL=https://app.leadsales.io/leads

HEADLESS=false
STORAGE_STATE_PATH=auth/leadsales-state.json

TZ=America/Mexico_City

EXPORT_BUTTON_TEXT=Exportar
CONFIRM_EXPORT_BUTTON_TEXT=Confirmar
POST_EXPORT_SUCCESS_TEXT=Exportación solicitada

# Opcionales
LEADSALES_EMAIL=tu-email@empresa.com
LEADSALES_PASSWORD=tu-password-seguro
```

### 2. Generar sesión autenticada

Ejecuta el script de bootstrap para hacer login manualmente y guardar la sesión:

```bash
npm run session
```

**Instrucciones del script interactivo:**

1. Se abrirá una ventana de Chromium
2. Haz login manualmente en LeadSales
3. ⚠️ **IMPORTANTE:** Marca el checkbox "Recordar mi usuario" antes de hacer login
4. Completa 2FA, captcha o cualquier verificación
5. Cuando estés dentro de LeadSales, regresa a la terminal
6. Presiona ENTER
7. El script guardará tu sesión en `auth/leadsales-state.json`

⚠️ **Importante:** No versiones `auth/leadsales-state.json`, ya está en `.gitignore`

**¿Por qué marcar "Recordar mi usuario"?**
- Extiende la duración de la sesión de ~7 días a 30-90 días
- Reduce la frecuencia de renovación manual
- Permite que el script funcione por más tiempo sin intervención

### 3. Probar localmente

Ejecuta el script de exportación en modo visible:

```bash
HEADLESS=false npm run export
```

O en modo headless:

```bash
npm run export
```

## 🤖 Configuración de GitHub Actions

### 1. Convertir `storageState` a base64

Después de generar `auth/leadsales-state.json`, conviértelo a base64 **comprimido**:

```bash
cat auth/leadsales-state.json | gzip -c | base64 -w 0
```

Copia el resultado (será una cadena larga, pero más corta que sin comprimir).

**Nota:** La compresión reduce el tamaño en ~70% para cumplir con el límite de 64KB de GitHub Secrets.

### 2. Configurar Secrets en GitHub

Ve a tu repositorio en GitHub → Settings → Secrets and variables → Actions → New repository secret

Crea los siguientes secrets:

| Secret | Valor | Requerido |
|--------|-------|-----------|
| `LEADSALES_STORAGE_STATE_B64` | El base64 **comprimido** del paso anterior | ✅ Sí |
| `LEADSALES_LOGIN_URL` | `https://app.leadsales.io/login` | ✅ Sí |
| `LEADSALES_LEADS_URL` | `https://app.leadsales.io/leads` | ✅ Sí |
| `EXPORT_BUTTON_TEXT` | `Exportar` | ✅ Sí |
| `CONFIRM_EXPORT_BUTTON_TEXT` | `Confirmar` | ✅ Sí |
| `POST_EXPORT_SUCCESS_TEXT` | `Exportación solicitada` | ⚠️ Opcional |
| `LEADSALES_EMAIL` | tu-email@empresa.com | ❌ No (fallback) |
| `LEADSALES_PASSWORD` | tu-password | ❌ No (fallback) |

### 3. Ejecutar workflow manualmente

1. Ve a tu repositorio en GitHub
2. Pestaña **Actions**
3. Selecciona el workflow **Request LeadSales Export**
4. Haz clic en **Run workflow** → **Run workflow**
5. Espera a que termine
6. Revisa los logs

### 4. Programación automática (Cron)

El workflow ya está configurado para ejecutarse automáticamente cada 30 minutos.

Si necesitas ajustar la frecuencia, edita `.github/workflows/request-leadsales-export.yml`:

```yaml
schedule:
  # Cada 30 minutos
  - cron: '*/30 * * * *'
  
  # Cada hora
  # - cron: '0 * * * *'
  
  # Cada 2 horas
  # - cron: '0 */2 * * *'
```

⚠️ **Nota:** GitHub Actions usa UTC. Ajusta el horario según tu zona horaria.

## 🔄 Login Automático (Fallback)

El script incluye un **sistema de login automático** que se activa cuando la sesión expira:

### Cómo funciona

1. El script detecta que la sesión expiró (redirige a login)
2. Automáticamente intenta hacer login usando `LEADSALES_EMAIL` y `LEADSALES_PASSWORD`
3. Marca el checkbox "Recordar mi usuario"
4. Si el login es exitoso, continúa con el flujo normal
5. Si falla (2FA, captcha, credenciales incorrectas), notifica el error

### Requisitos para login automático

✅ **Funciona si:**
- Tienes `LEADSALES_EMAIL` y `LEADSALES_PASSWORD` configurados
- NO hay 2FA activado en la cuenta
- NO hay captcha en el login
- Las credenciales son correctas

❌ **NO funciona si:**
- Hay 2FA activado (requiere código temporal)
- Hay captcha (requiere interacción humana)
- Hay verificación de dispositivo nuevo

### Configuración para login automático

En `.env` local:
```env
LEADSALES_EMAIL=tu-email@empresa.com
LEADSALES_PASSWORD=tu-password-seguro
```

En GitHub Actions secrets:
- `LEADSALES_EMAIL` (opcional)
- `LEADSALES_PASSWORD` (opcional)

⚠️ **Nota de seguridad:** Si no te sientes cómodo guardando la contraseña en GitHub Secrets, puedes omitir estas variables. El script fallará cuando expire la sesión y te notificará para renovarla manualmente.

### Duración de la sesión

Con "Recordar mi usuario" marcado:
- **Sin login automático:** Renovar cada 30-60 días manualmente
- **Con login automático:** Prácticamente indefinido (se renueva automáticamente)

## 🔧 Ajustar Selectores

Si la UI de LeadSales cambia, puedes ajustar los selectores sin modificar el código:

### Método 1: Variables de entorno

Edita `.env` o los secrets de GitHub:

```env
EXPORT_BUTTON_TEXT=Descargar CSV
CONFIRM_EXPORT_BUTTON_TEXT=Aceptar
POST_EXPORT_SUCCESS_TEXT=Descarga programada
```

### Método 2: Editar `src/selectors.js`

Si necesitas cambios más complejos (selectores CSS, XPath), edita:

- `getExportButton()` - Localiza el botón de exportación
- `getConfirmExportButton()` - Localiza el botón de confirmación
- `hasConfirmationModal()` - Detecta modales
- `waitForLeadsPageLoad()` - Espera a que cargue la página

## 🔐 Seguridad

### Buenas prácticas

- ✅ **No versionar `.env`** - Ya está en `.gitignore`
- ✅ **No versionar `auth/leadsales-state.json`** - Ya está en `.gitignore`
- ✅ **No compartir screenshots** si contienen datos personales
- ✅ **Usar cuenta dedicada** para automatización si es posible
- ✅ **Proteger secrets de GitHub** - Solo usuarios con permisos de admin pueden verlos
- ✅ **Rotar sesión periódicamente** - Ejecuta `npm run session` cada mes
- ✅ **Frecuencia moderada** - No ejecutar con más frecuencia de la necesaria

### Qué hacer si hay acceso no autorizado

1. Revoca inmediatamente la sesión actual
2. Cambia la contraseña de LeadSales
3. Ejecuta `npm run session` para generar nueva sesión
4. Actualiza el secret `LEADSALES_STORAGE_STATE_B64` en GitHub
5. Revisa logs de GitHub Actions por actividad sospechosa

## 🐛 Troubleshooting

### Error: "No se encontró el archivo de sesión"

**Causa:** No has ejecutado `npm run session`

**Solución:**

```bash
npm run session
```

Sigue las instrucciones interactivas.

### Error: "Timeout exceeded" durante navegación

**Causa:** La página nunca alcanza el estado `networkidle` debido a polling continuo, WebSockets o peticiones largas.

**Solución:**

El script ya incluye estrategias de fallback, pero si persiste el problema:

1. Aumenta el timeout en `.env`:
```env
NAVIGATION_TIMEOUT=120000  # 2 minutos
```

2. Verifica que la URL de leads es correcta:
```bash
# Abre el navegador visible para ver qué está pasando
HEADLESS=false npm run export
```

3. Si la página tiene mucha actividad de red, esto es normal. El script intentará:
   - Primero esperar `load` (más permisivo)
   - Luego esperar 3 segundos adicionales
   - Finalmente proceder con el resto del flujo

4. Verifica el screenshot `final_error_state.png` para ver en qué estado quedó la página

### Error: "La sesión ha expirado"

**Causa:** El `storageState` ya no es válido (expiró o fue revocado)

**Con login automático (si configuraste credenciales):**
- ✅ El script intentará login automático
- ✅ Si no hay 2FA/captcha, continuará automáticamente
- ❌ Si hay 2FA/captcha, fallará y necesitarás renovar manualmente

**Sin login automático o si el automático falló:**

**Solución local:**

```bash
npm run session
```

**IMPORTANTE:** Marca el checkbox "Recordar mi usuario" para extender la duración.

**Solución GitHub Actions:**

1. Ejecuta `npm run session` localmente (marca "Recordar mi usuario")
2. Convierte el nuevo archivo a base64 comprimido:
   ```bash
   cat auth/leadsales-state.json | gzip -c | base64 -w 0
   ```
3. Actualiza el secret `LEADSALES_STORAGE_STATE_B64` en GitHub

### Error: "No se pudo encontrar el botón de exportación"

**Causa:** El texto del botón cambió o la página no cargó correctamente

**Solución:**

1. Revisa el screenshot en `artifacts/error_export_button_not_found.png`
2. Identifica el texto real del botón
3. Actualiza `EXPORT_BUTTON_TEXT` en `.env` o en secrets de GitHub
4. Si el botón cambió radicalmente, edita `src/selectors.js`

### Error: "Modal de confirmación detectado pero no se encontró el botón"

**Causa:** El texto del botón de confirmación cambió

**Solución:**

1. Revisa `artifacts/confirmation_modal.png`
2. Identifica el texto real del botón
3. Actualiza `CONFIRM_EXPORT_BUTTON_TEXT`

### Error: 2FA requerido

**Causa:** LeadSales pide autenticación de dos factores

**Solución:**

Este proyecto no puede automatizar 2FA. Debes:

1. Ejecutar `npm run session` localmente cada vez que expire la sesión
2. Completar 2FA manualmente en el navegador visible
3. Guardar la nueva sesión
4. Actualizar el secret en GitHub si usas Actions

### GitHub Actions falla con "exit code 1"

**Causa:** Múltiples posibles

**Solución:**

1. Revisa los logs del workflow en GitHub Actions
2. Busca líneas con `[ERROR]`
3. Descarga los artifacts (screenshots) del workflow fallido
4. Compara con las soluciones anteriores

### Screenshots de diagnóstico

Cada error genera un screenshot en `artifacts/` con timestamp y etiqueta descriptiva:

- `error_on_login_page.png` - Redirigió a login (sesión expirada)
- `error_export_button_not_found.png` - No encontró el botón de exportación
- `confirmation_modal.png` - Modal de confirmación detectado
- `error_confirm_button_not_found.png` - No encontró el botón de confirmación
- `final_error_state.png` - Estado final cuando ocurre un error inesperado

## 📊 Monitoreo

### Logs en producción (GitHub Actions)

Los logs están disponibles en:

```
GitHub → Actions → Request LeadSales Export → [Run específico]
```

Busca líneas con:

- `[INFO]` - Operaciones normales
- `[ERROR]` - Errores

### Verificar que funciona

Después de ejecutar el workflow:

1. Revisa los logs del workflow (debe decir "✅ EXPORTACIÓN SOLICITADA EXITOSAMENTE")
2. Revisa el correo Gmail configurado en LeadSales
3. Deberías recibir un correo con el CSV adjunto
4. Zapier lo procesará en el siguiente paso

## 🔄 Actualización de la Sesión

### Cuándo actualizar

- La sesión expira (error en GitHub Actions)
- Cambias la contraseña de LeadSales
- LeadSales revoca sesiones por seguridad
- Cada mes como buena práctica

### Cómo actualizar

```bash
# 1. Generar nueva sesión localmente
npm run session

# 2. Convertir a base64
cat auth/leadsales-state.json | base64 -w 0

# 3. Actualizar secret en GitHub
# Settings → Secrets → LEADSALES_STORAGE_STATE_B64 → Update
```

## 📝 Scripts Disponibles

| Script | Comando | Descripción |
|--------|---------|-------------|
| Generar sesión | `npm run session` | Abre navegador visible para login manual |
| Solicitar exportación | `npm run export` | Ejecuta el script principal (headless) |
| Test local | `npm run test:local` | Igual que export pero modo visible |

## 🏗️ Estructura del Proyecto

```
leadsales-export-rpa/
├─ .github/
│  └─ workflows/
│     └─ request-leadsales-export.yml  # Workflow de GitHub Actions
├─ src/
│  ├─ auto-login.js                    # Login automático con fallback
│  ├─ bootstrap-session.js             # Script de login interactivo
│  ├─ request-export.js                # Script principal de exportación
│  ├─ selectors.js                     # Selectores configurables
│  └─ utils.js                         # Funciones reutilizables
├─ auth/
│  └─ .gitkeep                         # storageState se guarda aquí
├─ artifacts/
│  └─ .gitkeep                         # Screenshots se guardan aquí
├─ .env.example                        # Plantilla de variables de entorno
├─ .gitignore                          # Archivos a ignorar
├─ package.json                        # Dependencias y scripts
├─ package-lock.json                   # Lockfile de npm (versionado)
└─ README.md                           # Este archivo

```

## ⚠️ Limitaciones y Riesgos

### Dependencia de la UI

Este proyecto depende completamente de la interfaz web de LeadSales:

- ⚠️ Si LeadSales cambia el diseño, los selectores pueden fallar
- ⚠️ Si LeadSales cambia el flujo de exportación, el script puede no funcionar
- ⚠️ Si LeadSales implementa detección de bots, podría bloquear el acceso

### Mitigaciones

- ✅ Selectores configurables por variables de entorno
- ✅ Screenshots de diagnóstico en cada error
- ✅ Logs detallados para debugging
- ✅ Código modularizado para fácil ajuste
- ✅ Fallbacks en selectores (role, text, CSS)

### Alternativas futuras

Si LeadSales lanza acceso a API pública:

1. Reemplazar este proyecto por llamadas HTTP directas
2. Mayor confiabilidad
3. Menor mantenimiento
4. Sin dependencia de UI

## 🤝 Contribuir

Para ajustar el proyecto:

1. Haz cambios en `src/`
2. Prueba localmente con `HEADLESS=false npm run export`
3. Verifica que funciona en modo headless: `npm run export`
4. Documenta cambios en este README si afectan configuración

## 📄 Licencia

ISC

---

**Mantenido por:** [Tu equipo]

**Última actualización:** 2026-07-19
