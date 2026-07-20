#!/usr/bin/env node

import { chromium } from 'playwright';
import dotenv from 'dotenv';
import readline from 'readline';
import path from 'path';
import { fileURLToPath } from 'url';
import { requiredEnv, optionalEnv, ensureDir, logInfo, logError, fileExists, sleep } from './utils.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();

/**
 * Script interactivo para generar el archivo de sesión (storageState)
 * Este script abre un navegador visible para que el usuario haga login manualmente
 */
async function bootstrapSession() {
  let browser = null;
  
  try {
    logInfo('=== Iniciando proceso de bootstrap de sesión ===');
    
    // Cargar configuración
    const loginUrl = requiredEnv('LEADSALES_LOGIN_URL');
    const storageStatePath = optionalEnv('STORAGE_STATE_PATH', 'auth/leadsales-state.json');
    
    logInfo('Configuración cargada', { loginUrl, storageStatePath });
    
    // Verificar si ya existe una sesión
    if (await fileExists(storageStatePath)) {
      logInfo(`⚠️  Ya existe un archivo de sesión en: ${storageStatePath}`);
      logInfo('Este archivo será sobrescrito.');
      
      // Dar oportunidad de cancelar
      const shouldContinue = await askQuestion('\n¿Deseas continuar y sobrescribir la sesión existente? (s/n): ');
      if (shouldContinue.toLowerCase() !== 's') {
        logInfo('Operación cancelada por el usuario');
        process.exit(0);
      }
    }
    
    // Asegurar que existe el directorio auth
    const authDir = path.dirname(storageStatePath);
    await ensureDir(authDir);
    
    logInfo('Abriendo navegador Chromium...');
    
    // Abrir navegador en modo visible
    browser = await chromium.launch({
      headless: false,
      slowMo: 100, // Ralentizar un poco para mejor UX
    });
    
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    });
    
    const page = await context.newPage();
    
    logInfo(`Navegando a: ${loginUrl}`);
    await page.goto(loginUrl, { waitUntil: 'load' });
    await sleep(2000);
    
    console.log('\n' + '='.repeat(80));
    console.log('📋 INSTRUCCIONES:');
    console.log('='.repeat(80));
    console.log('1. Realiza el login manualmente en la ventana del navegador que se abrió');
    console.log('2. ⚠️  IMPORTANTE: Marca el checkbox "Recordar mi usuario" antes de hacer login');
    console.log('3. Completa cualquier paso de autenticación (2FA, captcha, etc.)');
    console.log('4. Espera a que estés completamente dentro de la plataforma LeadSales');
    console.log('5. Una vez dentro, regresa a esta terminal y presiona ENTER');
    console.log('='.repeat(80) + '\n');
    
    // Esperar a que el usuario confirme que ya hizo login
    await askQuestion('Presiona ENTER cuando hayas completado el login y estés dentro de LeadSales...');
    
    logInfo('Guardando sesión...');
    
    // Guardar el storageState
    await context.storageState({ path: storageStatePath });
    
    logInfo(`✅ Sesión guardada exitosamente en: ${storageStatePath}`);
    
    // Mostrar información sobre el siguiente paso
    console.log('\n' + '='.repeat(80));
    console.log('✅ SESIÓN GUARDADA EXITOSAMENTE');
    console.log('='.repeat(80));
    console.log('\nPróximos pasos:');
    console.log('1. Puedes cerrar la ventana del navegador');
    console.log('2. Ejecuta "npm run export" para probar la automatización');
    console.log('3. Para GitHub Actions, convierte el archivo a base64:');
    console.log(`   cat ${storageStatePath} | base64 -w 0`);
    console.log('='.repeat(80) + '\n');
    
    await browser.close();
    
  } catch (error) {
    logError('Error durante el bootstrap de sesión', error);
    
    if (browser) {
      await browser.close();
    }
    
    process.exitCode = 1;
  }
}

/**
 * Helper para hacer preguntas en la terminal
 * @param {string} question - Pregunta a mostrar
 * @returns {Promise<string>}
 */
function askQuestion(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

// Ejecutar el script
bootstrapSession();
