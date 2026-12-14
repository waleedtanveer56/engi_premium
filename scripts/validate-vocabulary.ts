import { validateVocabularyDataset } from '../src/utils/vocabularyValidation';

const report = validateVocabularyDataset();

console.log('=== ENGI PREMIUM VOCABULARY VALIDATION ===');
console.log(`Total Entries:              ${report.totalEntries}`);
console.log(`Unique Normalized Words:    ${report.uniqueNormalizedHeadwords}`);
console.log(`Single-Word Headwords:      ${report.singleWordHeadwords}`);
console.log(`Phrasal Verbs:              ${report.phrasalVerbCount}`);
console.log(`Word Pairs:                 ${report.wordPairCount}`);
console.log(`Other Multiword Phrases:    ${report.otherMultiwordCount}`);
console.log('\nBy Category:');
for (const [cat, count] of Object.entries(report.countsByCategory)) {
  console.log(`  - ${cat.padEnd(16)} ${count}`);
}
console.log('\nBy Level:');
for (const [lvl, count] of Object.entries(report.countsByLevel)) {
  console.log(`  - ${lvl.padEnd(16)} ${count}`);
}

if (report.errors.length > 0) {
  console.error(`\nFAILED with ${report.errors.length} error(s):`);
  for (const err of report.errors) {
    console.error(`  x ${err}`);
  }
  process.exit(1);
}

console.log('\nPASSED: Vocabulary library passed all quality and uniqueness checks.');
