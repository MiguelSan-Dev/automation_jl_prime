import { optionalEnv } from './utils.js';

/**
 * Configuración de textos para selectores
 * Estos valores se pueden sobrescribir con variables de entorno
 */
export const TEXTS = {
  EXPORT_BUTTON: optionalEnv('EXPORT_BUTTON_TEXT', 'Exportar'),
  CONFIRM_EXPORT: optionalEnv('CONFIRM_EXPORT_BUTTON_TEXT', 'Confirmar'),
  POST_EXPORT_SUCCESS: optionalEnv('POST_EXPORT_SUCCESS_TEXT', ''),
};

/**
 * Obtiene el locator del botón de exportación
 * Intenta múltiples estrategias con el texto configurado
 * @param {import('playwright').Page} page - Página de Playwright
 * @returns {import('playwright').Locator}
 */
export function getExportButton(page) {
  // Usar getByRole que es más robusto y busca texto en el contenido completo
  return page.getByRole('button', { name: TEXTS.EXPORT_BUTTON });
}

/**
 * Obtiene el locator del botón de confirmación de exportación
 * @param {import('playwright').Page} page - Página de Playwright
 * @returns {import('playwright').Locator}
 */
export function getConfirmExportButton(page) {
  // Usar getByRole que es más robusto
  return page.getByRole('button', { name: TEXTS.CONFIRM_EXPORT });
}

/**
 * Verifica si existe un modal o diálogo de confirmación
 * @param {import('playwright').Page} page - Página de Playwright
 * @returns {Promise<boolean>}
 */
export async function hasConfirmationModal(page) {
  try {
    // Buscar elementos comunes de modales
    const modalSelectors = [
      '[role="dialog"]',
      '[role="alertdialog"]',
      '.modal',
      '.dialog',
      '[class*="modal"]',
      '[class*="dialog"]',
    ];
    
    for (const selector of modalSelectors) {
      const modal = page.locator(selector);
      if (await modal.isVisible({ timeout: 2000 }).catch(() => false)) {
        return true;
      }
    }
    
    return false;
  } catch {
    return false;
  }
}

/**
 * Verifica si aparece el texto de éxito post-exportación
 * @param {import('playwright').Page} page - Página de Playwright
 * @returns {Promise<boolean>}
 */
export async function hasSuccessMessage(page) {
  if (!TEXTS.POST_EXPORT_SUCCESS) {
    return true; // Si no está configurado, asumimos éxito
  }
  
  try {
    await page.getByText(TEXTS.POST_EXPORT_SUCCESS, { exact: false }).waitFor({ 
      state: 'visible', 
      timeout: 10000 
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Espera a que la página de leads cargue completamente
 * Verifica indicadores comunes de carga
 * @param {import('playwright').Page} page - Página de Playwright
 * @param {number} timeout - Timeout en milisegundos
 */
export async function waitForLeadsPageLoad(page, timeout = 30000) {
  // Esperar a que el DOM esté listo
  await page.waitForLoadState('domcontentloaded', { timeout: 10000 });
  
  // Intentar esperar networkidle pero con timeout corto y sin fallar
  try {
    await page.waitForLoadState('networkidle', { timeout: 5000 });
  } catch {
    // Si no alcanza networkidle, no es crítico
    // Muchas apps modernas nunca alcanzan este estado
  }
  
  // Esperar a que no haya spinners de carga comunes
  const loadingSelectors = [
    '.loading',
    '.spinner',
    '[class*="loading"]',
    '[class*="spinner"]',
    '[data-testid*="loading"]',
    '[data-testid*="spinner"]',
  ];
  
  for (const selector of loadingSelectors) {
    try {
      await page.locator(selector).waitFor({ state: 'hidden', timeout: 3000 });
    } catch {
      // Ignorar si no existe o no se oculta
    }
  }
  
  // Esperar a que body tenga contenido visible
  try {
    await page.locator('body').waitFor({ state: 'visible', timeout: 5000 });
  } catch {
    // Si body no es visible, probablemente hay un problema mayor
  }
}
