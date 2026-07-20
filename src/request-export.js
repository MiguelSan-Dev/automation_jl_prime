#!/usr/bin/env node

import { chromium } from 'playwright';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  requiredEnv,
  optionalEnv,
  fileExists,
  logInfo,
  logError,
  takeScreenshot,
  isNotOnLoginPage,
  sleep,
} from './utils.js';
import {
  getExportButton,
  getConfirmExportButton,
  hasConfirmationModal,
  hasSuccessMessage,
  waitForLeadsPageLoad,
} from './selectors.js';
import { attemptAutoLogin } from './auto-login.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();

/**
 * Script principal para solicitar la exportación CSV de leads
 */
async function requestExport() {
  let browser = null;
  let context = null;
  
  try {
    logInfo('=== Iniciando solicitud de exportación de leads ===');
    
    // 1. Cargar y validar configuración
    const config = await loadConfig();
    logInfo('Configuración cargada', {
      loginUrl: config.loginUrl,
      leadsUrl: config.leadsUrl,
      headless: config.headless,
      hasStorageState: config.hasStorageState,
    });
    
    // 2. Validar que existe storageState o credenciales para login automático
    if (!config.hasStorageState) {
      if (config.email && config.password) {
        logInfo('⚠️  No hay storageState, pero hay credenciales configuradas');
        logInfo('Se intentará login automático desde cero');
      } else {
        throw new Error(
          `No se encontró el archivo de sesión en: ${config.storageStatePath}\n` +
          'Y no hay credenciales configuradas para login automático.\n\n' +
          'Opciones:\n' +
          '  1. Ejecuta "npm run session" para generar la sesión manualmente, o\n' +
          '  2. Configura LEADSALES_EMAIL y LEADSALES_PASSWORD en .env para login automático'
        );
      }
    }
    
    // 3. Iniciar navegador
    logInfo('Iniciando navegador Chromium...');
    browser = await chromium.launch({
      headless: config.headless,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-blink-features=AutomationControlled',
      ],
    });
    
    // 4. Crear contexto con storageState (si existe)
    logInfo('Creando contexto del navegador...');
    
    const contextOptions = {
      viewport: { width: 1280, height: 720 },
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    };
    
    // Solo cargar storageState si existe
    if (config.hasStorageState) {
      contextOptions.storageState = config.storageStatePath;
      logInfo('Usando sesión guardada');
    } else {
      logInfo('Creando sesión nueva (se hará login automático)');
    }
    
    context = await browser.newContext(contextOptions);
    
    const page = await context.newPage();
    
    // 5. Navegar a la página de leads
    logInfo(`Navegando a: ${config.leadsUrl}`);
    try {
      // Intentar primero con 'load' que es más permisivo
      await page.goto(config.leadsUrl, {
        waitUntil: 'load',
        timeout: config.navigationTimeout,
      });
      logInfo('✅ Navegación completada (load state)');
      
      // Dar tiempo adicional para que la página se estabilice
      await sleep(3000);
    } catch (error) {
      logError('Error al navegar, intentando estrategia alternativa', error);
      // Estrategia alternativa: navegar sin esperar networkidle
      await page.goto(config.leadsUrl, {
        waitUntil: 'domcontentloaded',
        timeout: config.navigationTimeout,
      });
      await sleep(5000); // Esperar más tiempo con esta estrategia
    }
    
    // 6. Validar que no quedamos en login
    if (!await isNotOnLoginPage(page, config.loginUrl)) {
      logInfo('⚠️  La sesión ha expirado, la página redirigió a login');
      await takeScreenshot(page, 'session_expired_redirected_to_login');
      
      // Intentar login automático si tenemos credenciales
      logInfo('Intentando login automático como fallback...');
      const autoLoginSuccess = await attemptAutoLogin(
        page,
        config.loginUrl,
        config.email,
        config.password
      );
      
      if (!autoLoginSuccess) {
        throw new Error(
          'La sesión ha expirado y el login automático falló.\n' +
          'Posibles causas:\n' +
          '  - No hay credenciales configuradas (LEADSALES_EMAIL y LEADSALES_PASSWORD)\n' +
          '  - Hay 2FA activado (requiere intervención manual)\n' +
          '  - Hay captcha (requiere intervención manual)\n' +
          '  - Las credenciales son incorrectas\n\n' +
          'Por favor ejecuta "npm run session" para generar una nueva sesión manualmente.'
        );
      }
      
      logInfo('✅ Login automático exitoso, continuando con el flujo...');
      
      // Navegar nuevamente a la página de leads después del login
      logInfo(`Navegando a página de leads después del login: ${config.leadsUrl}`);
      await page.goto(config.leadsUrl, {
        waitUntil: 'load',
        timeout: config.navigationTimeout,
      });
      await sleep(3000);
      
      // Validar que ahora sí estamos dentro
      if (!await isNotOnLoginPage(page, config.loginUrl)) {
        await takeScreenshot(page, 'auto_login_still_on_login');
        throw new Error(
          'Login automático pareció exitoso pero seguimos en la página de login.\n' +
          'Por favor ejecuta "npm run session" para generar una nueva sesión manualmente.'
        );
      }
    }
    
    logInfo('✅ Sesión válida, no estamos en la página de login');
    
    // 7. Esperar a que la página de leads cargue
    logInfo('Esperando a que la página de leads cargue completamente...');
    await waitForLeadsPageLoad(page, config.defaultTimeout);
    
    await takeScreenshot(page, 'leads_page_loaded');
    logInfo('✅ Página de leads cargada correctamente');
    
    // 8. Buscar y hacer clic en el botón de exportación
    logInfo('Buscando botón de exportación...');
    logInfo(`Texto del botón configurado: "${process.env.EXPORT_BUTTON_TEXT}"`);
    
    // Intentar encontrar todos los botones para debug
    const allButtons = await page.locator('button').all();
    logInfo(`Botones encontrados en la página: ${allButtons.length}`);
    
    // Listar los primeros 10 botones para debug
    for (let i = 0; i < Math.min(allButtons.length, 10); i++) {
      try {
        const buttonText = await allButtons[i].textContent();
        logInfo(`  Botón ${i + 1}: "${buttonText?.trim()}"`);
      } catch {
        // Ignorar si no se puede leer
      }
    }
    
    const exportButton = getExportButton(page);
    
    // Verificar que el botón existe
    try {
      await exportButton.waitFor({ state: 'visible', timeout: config.defaultTimeout });
      logInfo('✅ Botón de exportación encontrado');
    } catch (error) {
      await takeScreenshot(page, 'error_export_button_not_found');
      
      // Intentar estrategias alternativas más específicas
      logInfo('Intentando estrategias alternativas de búsqueda...');
      
      const alternativeSelectors = [
        `button:has-text("${process.env.EXPORT_BUTTON_TEXT}")`,
        `button >> text="${process.env.EXPORT_BUTTON_TEXT}"`,
        `button:text-is("${process.env.EXPORT_BUTTON_TEXT}")`,
        `button:text("${process.env.EXPORT_BUTTON_TEXT}")`,
      ];
      
      let found = false;
      for (const selector of alternativeSelectors) {
        try {
          const altButton = page.locator(selector).first();
          await altButton.waitFor({ state: 'visible', timeout: 3000 });
          logInfo(`✅ Botón encontrado con selector alternativo: ${selector}`);
          // Actualizar la referencia para usar este locator
          await altButton.click();
          found = true;
          break;
        } catch {
          logInfo(`  ❌ No funcionó: ${selector}`);
        }
      }
      
      if (found) {
        await sleep(2000);
        // Continuar con el flujo normal saltando el clic original
      } else {
        throw new Error(
          `No se pudo encontrar el botón de exportación con el texto: "${process.env.EXPORT_BUTTON_TEXT || 'Exportar'}"\n` +
          'Verifica la variable EXPORT_BUTTON_TEXT en tu configuración.\n' +
          'Los botones encontrados en la página fueron listados en los logs arriba.\n' +
          'Screenshot guardado en artifacts/ para diagnóstico.'
        );
      }
    }
    
    // Hacer clic en exportar (solo si no se hizo clic en las estrategias alternativas)
    try {
      if (await exportButton.isVisible({ timeout: 1000 })) {
        logInfo('Haciendo clic en botón de exportación...');
        await exportButton.click();
        await sleep(2000);
      }
    } catch {
      // Ya se hizo clic en estrategias alternativas
      logInfo('Clic ya realizado con selector alternativo');
    }
    
    // 9. Verificar si hay modal de confirmación
    logInfo('Verificando si hay modal de confirmación...');
    const hasModal = await hasConfirmationModal(page);
    
    if (hasModal) {
      logInfo('✅ Modal de confirmación detectado');
      await takeScreenshot(page, 'confirmation_modal');
      
      // Listar todos los botones en el modal para debug
      const modalButtons = await page.locator('button').all();
      logInfo(`Total de botones visibles: ${modalButtons.length}`);
      
      for (let i = 0; i < modalButtons.length; i++) {
        try {
          const isVisible = await modalButtons[i].isVisible();
          if (isVisible) {
            const buttonText = await modalButtons[i].textContent();
            logInfo(`  Botón visible ${i + 1}: "${buttonText?.trim()}"`);
          }
        } catch {
          // Ignorar si no se puede leer
        }
      }
      
      const confirmButton = getConfirmExportButton(page);
      
      try {
        await confirmButton.waitFor({ state: 'visible', timeout: 5000 });
        logInfo('Haciendo clic en botón de confirmación...');
        await confirmButton.click();
        logInfo('✅ Confirmación enviada');
      } catch (error) {
        await takeScreenshot(page, 'error_confirm_button_not_found');
        
        // Intentar estrategias alternativas
        logInfo('Intentando estrategias alternativas para el botón de confirmación...');
        
        const alternativeConfirmSelectors = [
          `button:has-text("${process.env.CONFIRM_EXPORT_BUTTON_TEXT}")`,
          `button >> text="${process.env.CONFIRM_EXPORT_BUTTON_TEXT}"`,
          `button:text-is("${process.env.CONFIRM_EXPORT_BUTTON_TEXT}")`,
          `button:text("${process.env.CONFIRM_EXPORT_BUTTON_TEXT}")`,
          // A veces el botón de confirmación está en un diálogo
          `[role="dialog"] button:has-text("${process.env.CONFIRM_EXPORT_BUTTON_TEXT}")`,
          `[role="alertdialog"] button:has-text("${process.env.CONFIRM_EXPORT_BUTTON_TEXT}")`,
          `.modal button:has-text("${process.env.CONFIRM_EXPORT_BUTTON_TEXT}")`,
        ];
        
        let confirmFound = false;
        for (const selector of alternativeConfirmSelectors) {
          try {
            const altConfirmButton = page.locator(selector).first();
            await altConfirmButton.waitFor({ state: 'visible', timeout: 2000 });
            logInfo(`✅ Botón de confirmación encontrado con selector: ${selector}`);
            await altConfirmButton.click();
            logInfo('✅ Confirmación enviada con selector alternativo');
            confirmFound = true;
            break;
          } catch {
            logInfo(`  ❌ No funcionó: ${selector}`);
          }
        }
        
        if (!confirmFound) {
          logInfo('⚠️  No se pudo encontrar el botón de confirmación, pero la exportación puede haberse solicitado');
          logInfo('Intentando cerrar el modal con ESC...');
          await page.keyboard.press('Escape');
          await sleep(1000);
        }
      }
    } else {
      logInfo('No se detectó modal de confirmación, continuando...');
    }
    
    // 10. Esperar procesamiento
    logInfo('Esperando a que LeadSales procese la solicitud...');
    await sleep(3000);
    
    // 11. Verificar mensaje de éxito si está configurado
    if (process.env.POST_EXPORT_SUCCESS_TEXT) {
      logInfo('Verificando mensaje de éxito...');
      const success = await hasSuccessMessage(page);
      
      if (success) {
        logInfo('✅ Mensaje de éxito detectado');
      } else {
        logInfo('⚠️  No se detectó mensaje de éxito, pero esto puede ser normal');
      }
    }
    
    await takeScreenshot(page, 'post_export_state');
    
    // 12. Guardar storageState actualizado (incluyendo cookies frescas)
    logInfo('Guardando sesión actualizada...');
    await context.storageState({ path: config.storageStatePath });
    logInfo('✅ Sesión guardada (esto puede extender la validez de las cookies)');
    
    // 13. Cerrar navegador
    await browser.close();
    
    logInfo('=== ✅ Exportación solicitada exitosamente ===');
    console.log('\n' + '='.repeat(80));
    console.log('✅ EXPORTACIÓN SOLICITADA EXITOSAMENTE');
    console.log('='.repeat(80));
    console.log('\nLeadSales enviará el CSV al correo configurado.');
    console.log('El siguiente paso (Zapier) se encargará de procesarlo.');
    console.log('='.repeat(80) + '\n');
    
    process.exitCode = 0;
    
  } catch (error) {
    logError('❌ Error durante la solicitud de exportación', error);
    
    // Intentar tomar screenshot final del error
    if (context) {
      try {
        const pages = context.pages();
        if (pages.length > 0) {
          await takeScreenshot(pages[0], 'final_error_state');
        }
      } catch (screenshotError) {
        logError('No se pudo tomar screenshot final', screenshotError);
      }
    }
    
    if (browser) {
      await browser.close();
    }
    
    console.error('\n' + '='.repeat(80));
    console.error('❌ ERROR: No se pudo completar la solicitud de exportación');
    console.error('='.repeat(80));
    console.error('\nRevisa los logs arriba y los screenshots en artifacts/');
    console.error('='.repeat(80) + '\n');
    
    process.exitCode = 1;
  }
}

/**
 * Carga y valida la configuración desde variables de entorno
 * @returns {Promise<Object>}
 */
async function loadConfig() {
  const loginUrl = requiredEnv('LEADSALES_LOGIN_URL');
  const leadsUrl = requiredEnv('LEADSALES_LEADS_URL');
  const storageStatePath = optionalEnv('STORAGE_STATE_PATH', 'auth/leadsales-state.json');
  const headless = optionalEnv('HEADLESS', 'true') === 'true';
  const defaultTimeout = parseInt(optionalEnv('DEFAULT_TIMEOUT', '30000'), 10);
  const navigationTimeout = parseInt(optionalEnv('NAVIGATION_TIMEOUT', '60000'), 10);
  
  // Credenciales opcionales para login automático
  const email = optionalEnv('LEADSALES_EMAIL', '');
  const password = optionalEnv('LEADSALES_PASSWORD', '');
  
  const hasStorageState = await fileExists(storageStatePath);
  
  return {
    loginUrl,
    leadsUrl,
    storageStatePath,
    headless,
    defaultTimeout,
    navigationTimeout,
    hasStorageState,
    email,
    password,
  };
}

// Ejecutar el script
requestExport();
