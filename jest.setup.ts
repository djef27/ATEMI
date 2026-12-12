/**
 * Shared Jest setup.
 *
 * Some UI suites mount pages that fire several independent async effects
 * (geography, delivery zones, stock, quote, payment methods). On a loaded
 * Windows worker those effects can legitimately take longer than the
 * 1s Testing Library default, while the Jest default test timeout is 5s.
 * Raising the async utility timeout and the per-test budget does not change
 * any assertion: tests still fail if the expected UI never appears.
 */
import { configure } from '@testing-library/dom';

configure({ asyncUtilTimeout: 5000 });
jest.setTimeout(20000);
