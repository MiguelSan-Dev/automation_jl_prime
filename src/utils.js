import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Obtiene una variable de entorno requerida
 * @param {string} name - Nombre de la variable
 * @returns {string}
 * @throws {Error} Si la variable no existe
 */
export function requiredEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Variable de entorno requerida no encontrada: ${name}`);
  }
  return value;
}

/**
 * Obtiene una variable de entorno opcional con valor por defecto
 * @param {string} name - Nombre de la variable
 * @param {string} fallback - Valor por defecto
 * @returns {string}
 */
export function optionalEnv(name, fallback = '') {
  return process.env[name] || fallback;
}

/**
 * Asegura que un directorio existe, creándolo si es necesario
 * @param {string} dirPath - Ruta del directorio
 */
export async function ensureDir(dirPath) {
  try {
    await fs.access(dirPath);
  } catch {
    await fs.mkdir(dirPath, { recursive: true });
  }
}

/**
 * Genera un timestamp formateado para nombres de archivo
 * @returns {string}
 */
export function timestampForFile() {
  const now = new Date();
  return now.toISOString().replace(/[:.]/g, '-').replace('T', '_').slice(0, -5);
}

/**
 * Toma un screenshot de la página actual
 * @param {import('playwright').Page} page - Página de Playwright
 * @param {string} label - Etiqueta descriptiva
 * @returns {Promise<string>} Ruta del archivo guardado
 */
export async function takeScreenshot(page, label) {
  const timestamp = timestampForFile();
  const filename = `${timestamp}_${label}.png`;
  const artifactsDir = path.join(process.cwd(), 'artifacts');
  
  await ensureDir(artifactsDir);
  
  const filepath = path.join(artifactsDir, filename);
  await page.screenshot({ path: filepath, fullPage: true });
  
  logInfo(`Screenshot guardado: ${filepath}`);
  return filepath;
}

/**
 * Verifica si un archivo existe
 * @param {string} filepath - Ruta del archivo
 * @returns {Promise<boolean>}
 */
export async function fileExists(filepath) {
  try {
    await fs.access(filepath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Registra un mensaje de información
 * @param {string} message - Mensaje
 * @param {Object} metadata - Metadata adicional opcional
 */
export function logInfo(message, metadata = null) {
  const timestamp = new Date().toISOString();
  const metaStr = metadata ? ` | ${JSON.stringify(metadata)}` : '';
  console.log(`[${timestamp}] [INFO] ${message}${metaStr}`);
}

/**
 * Registra un mensaje de error
 * @param {string} message - Mensaje
 * @param {Error} error - Error opcional
 */
export function logError(message, error = null) {
  const timestamp = new Date().toISOString();
  console.error(`[${timestamp}] [ERROR] ${message}`);
  if (error) {
    console.error(`[${timestamp}] [ERROR] ${error.message}`);
    if (error.stack) {
      console.error(`[${timestamp}] [ERROR] Stack: ${error.stack}`);
    }
  }
}

/**
 * Intenta hacer clic en un locator de forma segura con retry
 * @param {import('playwright').Locator} locator - Locator de Playwright
 * @param {string} label - Etiqueta descriptiva para logs
 * @param {number} timeout - Timeout en milisegundos
 * @returns {Promise<boolean>} true si tuvo éxito, false si falló
 */
export async function safeClick(locator, label, timeout = 30000) {
  try {
    logInfo(`Intentando hacer clic en: ${label}`);
    await locator.click({ timeout });
    logInfo(`Clic exitoso en: ${label}`);
    return true;
  } catch (error) {
    logError(`Error al hacer clic en: ${label}`, error);
    return false;
  }
}

/**
 * Espera un tiempo determinado
 * @param {number} ms - Milisegundos a esperar
 */
export async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Valida que una página no esté en la pantalla de login
 * @param {import('playwright').Page} page - Página de Playwright
 * @param {string} loginUrl - URL de login
 * @returns {Promise<boolean>} true si NO está en login
 */
export async function isNotOnLoginPage(page, loginUrl) {
  const currentUrl = page.url();
  return !currentUrl.includes(loginUrl) && !currentUrl.includes('/login');
}
