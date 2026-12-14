import type { MockExamDefinition } from '../../types';
import { MOCK_1 } from './mock1';
import { MOCK_2 } from './mock2';
import { MOCK_3 } from './mock3';
import { TERM_TEST_PACKAGES, type TermExamPackage } from './termTests';

export const ALL_MOCKS: MockExamDefinition[] = [MOCK_1, MOCK_2, MOCK_3];

export function getMockById(id: string): MockExamDefinition | undefined {
  return ALL_MOCKS.find((m) => m.id === id);
}

export function getTermPackageById(id: string): TermExamPackage | undefined {
  if (id === 'term-core' || id === 'term-reading' || id === 'term-writing') {
    return TERM_TEST_PACKAGES[id];
  }
  return undefined;
}

export { MOCK_1, MOCK_2, MOCK_3, TERM_TEST_PACKAGES };
