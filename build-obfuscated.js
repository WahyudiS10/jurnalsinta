#!/usr/bin/env node
/**
 * Build script: Obfuscate app.js untuk produksi
 * 
 * Cara pakai:
 * 1. npm install -g javascript-obfuscator
 * 2. node build-obfuscated.js
 * 3. Hasil: app.obfuscated.js (paste ke index.html atau rename)
 * 
 * Atau manual via https://obfuscator.io
 */

const fs = require('fs');
const path = require('path');
const { Obfuscator } = require('javascript-obfuscator');

const inputFile = path.join(__dirname, 'app.js');
const outputFile = path.join(__dirname, 'app.obfuscated.js');

const source = fs.readFileSync(inputFile, 'utf8');

const obfuscated = Obfuscator.obfuscate(source, {
    compact: true,
    controlFlowFlattening: true,
    controlFlowFlatteningThreshold: 0.75,
    deadCodeInjection: true,
    deadCodeInjectionThreshold: 0.4,
    debugProtection: false, // disable untuk performance
    disableConsoleOutput: false, // simpan console untuk log
    domainLock: [],
    forceTransformStrings: true,
    identifierNamesCache: 30,
    ignoreImports: true,
    log: false,
    numericLiteralSequence: 4,
    numbersToStrings: true,
    optionsRenaming: true,
    renameProperties: true,
    selfDefending: false,
    simplify: true,
    splitStrings: true,
    splitStringsChunkLength: 6,
    stringArray: true,
    stringArrayEncoding: ['base64'],
    stringArrayThreshold: 0.75,
    stringArrayShuffle: true,
    transformObjectKeys: true,
    unicodeEscapeSequence: false
});

fs.writeFileSync(outputFile, obfuscated.getObfuscatedCode(), 'utf8');
console.log('✓ Obfuscated:', outputFile, `(${(obfuscated.getObfuscatedCode().length / 1024).toFixed(1)} KB)`);