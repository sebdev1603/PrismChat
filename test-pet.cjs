const assert = require('node:assert/strict');
global.window = {};
require('./pet.js');
const { parsePetFromPrompt, generatePetGifs } = window.PrismPet;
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
console.log('Pet identity, variety and lazy animation checks passed.');
