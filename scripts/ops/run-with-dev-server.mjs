// Orchestrateur unique : lance le serveur de dev si nécessaire, exécute un test, puis arrête le serveur
import { spawn } from 'child_process';
import fetch from 'node-fetch';
import { readFileSync } from 'fs';
import { existsSync } from 'fs';
import { writeFileSync } from 'fs';

// Chemins en relatif au projet
const PROJECT_ROOT = './';
const LOG_DIR = './logs';
const DEVSERVER_LOG = pathJoin(LOG_DIR, 'devserver.log');
const DEVSERVER_ERR = pathJoin(LOG_DIR, 'devserver.err');

// S'assurer que le dossier logs existe et est ignoré par Git (déjà dans .gitignore)
if (!existsSync(LOG_DIR)) {
  const mkdir = require('mkdir');
  mkdir.sync(LOG_DIR);
}

// Test 1 : le serveur répond déjà ?
async function testPortReady(timeoutMs = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch('http://localhost:3000/');
      if (res.ok) {
        return true;
      }
    } catch (e) {
      // Connexion refusée, c'est normal on attend
    }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  return false;
}

// Lancer le serveur de dev
function launchDevServer() {
  return new Promise((resolve, reject) => {
    const env = Object process.env;
    const child = spawn('npm.cmd', ['run', 'dev', '--', '-p', '3000'], {
      cwd: PROJECT_ROOT,
      env: env,
      stdio: ['pipe', 'pipe', 'pipe'],
      detached: false
    });
    
    let stdoutData = '';
    let stderrData = '';
    
    child.stdout.on('data', (data) => {
      stdoutData += data.toString();
    });
    
    child.stderr.on('data', (data) => {
      stderrData += data.toString();
    });
    
    child.on('error', (err) => {
      reject(new Error(`Erreur lancement serveur : ${err.message}`));
    });
    
    child.on('exit', (code) => {
      // Serveur déjà arrêté immédiatement
      resolve({ code, stdout: stdoutData, stderr: stderrData });
    });
    
    // Exporter les références pour contrôle ultérieur
    resolve({ child, stdoutData, stderrData });
  });
}

// Arrêter le serveur
function terminateServer(child) {
  try {
    if (child && !child.killed) {
      // Envoyer SIGKILL au processus groupe complet
      try {
        process.kill(-child.pid, 'SIGKILL');
      } catch (e) {
        // Ignoré
      }
      child.kill();
    }
  } catch (e) {
    // Ignoré en cas d'échec
  }
}

// Fonction utilitaire pour les chemins
function pathJoin(...paths) {
  return paths.join('/').replace(/\\/g, '/');
}

// Programme principal
async function main() {
  // Récupérer la commande de test à exécuter
  const testCommand = process.argv[2];
  
  if (!testCommand) {
    console.error('Usage: node run-with-dev-server.mjs "<command>"');
    console.error('Exemple: node run-with-dev-server.mjs "curl -s http://localhost:3000/"');
    process.exit(1);
  }
  
  let serverChild = null;
  
  try {
    // Étape 1 : tester si le serveur répond déjà
    const isReady = await testPortReady(10000);
    
    if (!isReady) {
      // Étape 2 : lancer le serveur
      console.log('Démarrage du serveur de développement...');
      const result = await launchDevServer();
      serverChild = result.child;
      
      // Attendre que le serveur soit prêt
      const ready = await testPortReady(30000);
      if (!ready) {
        console.error('❌ Serveur non disponible après 30 secondes');
        process.exit(1);
      }
      console.log('⅒ Serveur prêt');
    } else {
      console.log('⅒ Serveur déjà en cours d\'exécution');
    }
    
    // Étape 3 : exécuter la commande de test
    console.log(`\nExécution du test : ${testCommand}`);
    
    // Exécuter dans le même processus node (on utilise eval avec la commande)
    // Note: c'est limité, on lance plutôt le en tant que commande externe
    const testResult = await runTestCommand(testCommand);
    
    // Retourner le code de sortie
    process.exit(testResult.exitCode || 1);
    
  } finally {
    // Étape 4 : arrêter proprement le serveur
    if (serverChild) {
      terminateServer(serverChild);
    }
  }
}

// Exécuter une commande de test et en renvoyer le code de sortie
async function runTestCommand(testCommand) {
  return new Promise((resolve) => {
    // Parser la commande simple
    const args = testCommand.split(' ');
    const command = args[0];
    const cmdArgs = args.slice(1);
    
    try {
      const child = spawn(command, cmdArgs, {
        cwd: PROJECT_ROOT,
        env: process.env,
        stdio: ['pipe', 'pipe', 'pipe']
      });
      
      let stdout = '';
      let stderr = '';
      
      child.stdout.on('data', (data) => { stdout += data.toString(); });
      child.stderr.on('data', (data) => { stderr += data.toString(); });
      
      // Attendre avec un timeout
      const timeout = 30000;
      const start = Date.now();
      
      let resolved = false;
      
      child.on('close', (code) => {
        resolved = true;
        resolve({
          exitCode: code,
          stdout: stdout,
          stderr: stderr
        });
      });
      
      child.on('error', (err) => {
        if (!resolved) {
          resolved = true;
          resolve({
            exitCode: -1,
            stdout: stdout,
            stderr: `Erreur: ${err.message}`
          });
        }
      });
      
      // Timeout
      setTimeout(() => {
        if (!resolved) {
          resolved = true;
          child.kill();
          resolve({
            exitCode: -1,
            stdout: stdout,
            stderr: `Timeout de ${timeout}ms dépassé`
          });
        }
      }, timeout);
      
    } catch (e) {
      resolve({
        exitCode: -1,
        stdout: '',
        stderr: `Erreur: ${e.message}`
      });
    }
  });
}

main().catch(err => {
  console.error('Erreur fatale:', err);
  process.exit(1);
});