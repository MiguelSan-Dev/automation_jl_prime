import { logInfo, logError, sleep, takeScreenshot } from './utils.js';

/**
 * Intenta hacer login automático en LeadSales
 * Solo funciona si no hay 2FA, captcha o verificaciones adicionales
 * 
 * @param {import('playwright').Page} page - Página de Playwright
 * @param {string} loginUrl - URL de login
 * @param {string} email - Email de usuario
 * @param {string} password - Contraseña
 * @returns {Promise<boolean>} true si el login fue exitoso
 */
export async function attemptAutoLogin(page, loginUrl, email, password) {
  try {
    logInfo('=== Intentando login automático ===');
    
    // Verificar que tenemos credenciales
    if (!email || !password) {
      logError('No hay credenciales configuradas (LEADSALES_EMAIL y LEADSALES_PASSWORD)');
      return false;
    }
    
    // Navegar a la página de login
    logInfo(`Navegando a página de login: ${loginUrl}`);
    await page.goto(loginUrl, { waitUntil: 'load', timeout: 30000 });
    await sleep(2000);
    
    // Tomar screenshot del estado inicial
    await takeScreenshot(page, 'auto_login_initial');
    
    // Buscar campos de email y password
    logInfo('Buscando campos de login...');
    
    // Campo de email - múltiples estrategias
    const emailSelectors = [
      'input[type="email"]',
      'input[name="email"]',
      'input[placeholder*="mail" i]',
      'input[autocomplete="email"]',
    ];
    
    let emailInput = null;
    for (const selector of emailSelectors) {
      try {
        emailInput = page.locator(selector).first();
        if (await emailInput.isVisible({ timeout: 2000 })) {
          logInfo(`✅ Campo de email encontrado con: ${selector}`);
          break;
        }
      } catch {
        continue;
      }
    }
    
    if (!emailInput || !await emailInput.isVisible({ timeout: 1000 })) {
      logError('No se pudo encontrar el campo de email');
      await takeScreenshot(page, 'auto_login_email_not_found');
      return false;
    }
    
    // Campo de password
    const passwordSelectors = [
      'input[type="password"]',
      'input[name="password"]',
      'input[placeholder*="contraseña" i]',
      'input[autocomplete="current-password"]',
    ];
    
    let passwordInput = null;
    for (const selector of passwordSelectors) {
      try {
        passwordInput = page.locator(selector).first();
        if (await passwordInput.isVisible({ timeout: 2000 })) {
          logInfo(`✅ Campo de password encontrado con: ${selector}`);
          break;
        }
      } catch {
        continue;
      }
    }
    
    if (!passwordInput || !await passwordInput.isVisible({ timeout: 1000 })) {
      logError('No se pudo encontrar el campo de password');
      await takeScreenshot(page, 'auto_login_password_not_found');
      return false;
    }
    
    // Llenar credenciales
    logInfo('Llenando credenciales...');
    await emailInput.clear();
    await emailInput.fill(email);
    await sleep(500);
    
    await passwordInput.clear();
    await passwordInput.fill(password);
    await sleep(500);
    
    // Buscar y marcar checkbox "Recordar mi usuario"
    logInfo('Buscando checkbox "Recordar mi usuario"...');
    const rememberCheckboxSelectors = [
      'input[type="checkbox"]',
      'label:has-text("Recordar") input',
      'label:has-text("recordar") input',
    ];
    
    let rememberCheckbox = null;
    for (const selector of rememberCheckboxSelectors) {
      try {
        const checkbox = page.locator(selector).first();
        if (await checkbox.isVisible({ timeout: 2000 })) {
          rememberCheckbox = checkbox;
          logInfo(`✅ Checkbox encontrado con: ${selector}`);
          break;
        }
      } catch {
        continue;
      }
    }
    
    if (rememberCheckbox) {
      try {
        const isChecked = await rememberCheckbox.isChecked();
        if (!isChecked) {
          await rememberCheckbox.check();
          logInfo('✅ Checkbox "Recordar mi usuario" marcado');
        } else {
          logInfo('✅ Checkbox ya estaba marcado');
        }
      } catch (error) {
        logError('No se pudo marcar el checkbox, pero continuando...', error);
      }
    } else {
      logInfo('⚠️  No se encontró checkbox "Recordar mi usuario", continuando sin marcarlo');
    }
    
    await takeScreenshot(page, 'auto_login_before_submit');
    
    // Buscar botón de login
    logInfo('Buscando botón de login...');
    const loginButtonSelectors = [
      'button:has-text("Ingresar")',
      'button:has-text("Iniciar")',
      'button[type="submit"]',
      'button:has-text("Login")',
      'input[type="submit"]',
    ];
    
    let loginButton = null;
    for (const selector of loginButtonSelectors) {
      try {
        loginButton = page.locator(selector).first();
        if (await loginButton.isVisible({ timeout: 2000 })) {
          logInfo(`✅ Botón de login encontrado con: ${selector}`);
          break;
        }
      } catch {
        continue;
      }
    }
    
    if (!loginButton || !await loginButton.isVisible({ timeout: 1000 })) {
      logError('No se pudo encontrar el botón de login');
      await takeScreenshot(page, 'auto_login_button_not_found');
      return false;
    }
    
    // Hacer clic en login
    logInfo('Haciendo clic en botón de login...');
    await loginButton.click();
    
    // Esperar a que se procese el login
    logInfo('Esperando respuesta del servidor...');
    await sleep(3000);
    
    await takeScreenshot(page, 'auto_login_after_submit');
    
    // Verificar si aparecen mensajes de error
    const errorSelectors = [
      'text=/contraseña.*incorrecta/i',
      'text=/credenciales.*inválidas/i',
      'text=/usuario.*no.*encontrado/i',
      'text=/error.*autenticación/i',
      '.alert-error',
      '.error-message',
      '[role="alert"]:has-text("error")',
    ];
    
    for (const selector of errorSelectors) {
      try {
        const errorElement = page.locator(selector).first();
        if (await errorElement.isVisible({ timeout: 1000 })) {
          const errorText = await errorElement.textContent();
          logError(`Error de login detectado: ${errorText}`);
          await takeScreenshot(page, 'auto_login_error');
          return false;
        }
      } catch {
        // No hay error, continuar
      }
    }
    
    // Verificar si hay 2FA, captcha u otros obstáculos
    const obstacleIndicators = [
      'text="código de verificación" i',
      'text="autenticación de dos factores" i',
      'text="2FA" i',
      'text="verificación" i',
      '[class*="captcha"]',
      'iframe[src*="captcha"]',
    ];
    
    for (const selector of obstacleIndicators) {
      try {
        const obstacle = page.locator(selector).first();
        if (await obstacle.isVisible({ timeout: 1000 })) {
          logError('Se detectó 2FA, captcha o verificación adicional');
          await takeScreenshot(page, 'auto_login_obstacle_detected');
          return false;
        }
      } catch {
        // No hay obstáculo, continuar
      }
    }
    
    // Esperar a que la URL cambie (indicador de login exitoso)
    logInfo('Esperando redirección post-login...');
    await page.waitForURL(url => !url.includes('/login') && !url.includes('/sign-in'), {
      timeout: 15000,
    }).catch(() => {
      logInfo('No hubo cambio de URL, verificando de otra forma...');
    });
    
    await sleep(2000);
    await takeScreenshot(page, 'auto_login_final_state');
    
    // Verificar que no estamos en la página de login
    const currentUrl = page.url();
    if (currentUrl.includes('/login') || currentUrl.includes('/sign-in')) {
      logError('Login automático falló: aún estamos en la página de login');
      return false;
    }
    
    logInfo('✅ Login automático completado exitosamente');
    return true;
    
  } catch (error) {
    logError('Error durante login automático', error);
    try {
      await takeScreenshot(page, 'auto_login_exception');
    } catch {
      // Ignorar error de screenshot
    }
    return false;
  }
}
