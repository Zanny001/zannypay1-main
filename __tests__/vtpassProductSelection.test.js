import { requiresVtpassVariation } from '../src/utils/vtpassProductSelection';

describe('VTpass product variation requirements', () => {
  it.each([
    ['airtime', 'mtn', 'fixed', false],
    ['water', 'lagos-water', 'fixed', false],
    ['water', 'lagos-water', 'variation', true],
    ['electricity', 'ikeja-electric', 'fixed', true],
    ['tv', 'dstv', 'fixed', true],
    ['internet', 'fibre-service', 'fixed', true],
    ['education', 'waec-registration', 'fixed', true],
    ['insurance', 'motor-insurance', 'fixed', true],
  ])('returns %s/%s/%s => %s', (category, serviceId, productType, expected) => {
    expect(requiresVtpassVariation(category, serviceId, productType)).toBe(expected);
  });
});
