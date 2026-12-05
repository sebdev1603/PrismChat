const assert = require('node:assert/strict');
global.window = {};
require('./pet.js');
const { parsePetFromPrompt, generatePetGifs, normalizePetSpec, exportPetSpec, importPetSpec } = window.PrismPet;
const jelly = parsePetFromPrompt('a sleepy jellyfish named Drift with a crown');
assert.equal(jelly.name, 'Drift');
assert.equal(jelly.species, 'jellyfish');
assert.equal(jelly.accessory, 'crown');
assert.notEqual(jelly.emoji, parsePetFromPrompt('a satellite').emoji);
assert.ok(parsePetFromPrompt('a cactus').shapes.length);

const reference = 'data:image/png;base64,' + 'A'.repeat(70);
const first = generatePetGifs({ spriteDataUrl: reference + 'X' });
const second = generatePetGifs({ spriteDataUrl: reference + 'Y' });
assert.notEqual(first, second, 'different same-length images need separate previews');
assert.equal(first, generatePetGifs({ spriteDataUrl: reference + 'X' }));
assert.equal(typeof Object.getOwnPropertyDescriptor(first, 'walk').get, 'function');

const original = normalizePetSpec({
  ...parsePetFromPrompt('a cactus named Prickles'),
  spriteDataUrl: reference,
  customGifUrl: 'data:image/gif;base64,R0lGODlh',
  voiceStyle: 'Upbeat',
});
const exported = exportPetSpec(original);
const imported = importPetSpec(exported);
assert.deepEqual({ ...imported, id: original.id }, original);
assert.notEqual(imported.id, original.id);
assert.notEqual(importPetSpec(exported).id, imported.id);
const tampered = JSON.parse(exported);
Object.assign(tampered.pet, { id: 'premade_mochi', premade: true });
const copy = importPetSpec(JSON.stringify(tampered));
assert.notEqual(copy.id, 'premade_mochi');
assert.equal(copy.premade, false);
tampered.pet.spriteDataUrl = 'https://example.com/pet.png';
assert.throws(() => importPetSpec(JSON.stringify(tampered)), /embedded/);
assert.throws(() => importPetSpec('{'), SyntaxError);
assert.throws(() => importPetSpec('{"displayName":"Mochi","spriteVersionNumber":2}'), /PrismChat pet JSON/);
console.log('Pet identity, animation, and JSON import/export checks passed.');
