import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  calculateBodyComposition,
  calculateNavyBodyFat,
  fromMetricLength,
  fromMetricWeight,
} from "../src/index.ts";

const cases = [
  {
    biologicalSex: "male",
    canonical: { height: 172.5, neck: 38, waist: 84 },
    expectedPercent: 16.6,
  },
  {
    biologicalSex: "female",
    canonical: { height: 165, neck: 32, waist: 75, hips: 100 },
    expectedPercent: 29.9,
  },
];
const canonicalWeightKg = 73.4;

test("Navy estimates match canonical metric inputs for independent unit preferences", () => {
  for (const { biologicalSex, canonical, expectedPercent } of cases) {
    const metricEstimate = calculateNavyBodyFat({
      biologicalSex,
      ...canonical,
      bodyMeasurementUnit: "cm",
    });
    assert.equal(metricEstimate, expectedPercent, `${biologicalSex} metric reference`);
    const metricComposition = calculateBodyComposition({
      biologicalSex,
      ...canonical,
      weight: canonicalWeightKg,
      weightUnit: "kg",
      bodyMeasurementUnit: "cm",
    });

    for (const weightUnit of ["kg", "lb"]) {
      for (const bodyMeasurementUnit of ["cm", "in"]) {
        const input = {
          biologicalSex,
          height: fromMetricLength(canonical.height, bodyMeasurementUnit),
          neck: fromMetricLength(canonical.neck, bodyMeasurementUnit),
          waist: fromMetricLength(canonical.waist, bodyMeasurementUnit),
          weight: fromMetricWeight(canonicalWeightKg, weightUnit),
          ...(canonical.hips == null ? {} : {
            hips: fromMetricLength(canonical.hips, bodyMeasurementUnit),
          }),
          bodyMeasurementUnit,
          weightUnit,
        };
        const estimate = calculateNavyBodyFat(input);
        assert.equal(
          estimate,
          metricEstimate,
          `${biologicalSex} estimate with ${weightUnit} and ${bodyMeasurementUnit}`,
        );
        assert.deepEqual(
          calculateBodyComposition(input),
          metricComposition,
          `${biologicalSex} composition with ${weightUnit} and ${bodyMeasurementUnit}`,
        );
      }
    }
  }
});

test("optional scale weight does not block estimates, and female hips remain required", () => {
  for (const { biologicalSex, canonical, expectedPercent } of cases) {
    const estimateWithoutWeight = calculateBodyComposition({
      biologicalSex,
      ...canonical,
      bodyMeasurementUnit: "cm",
    });
    assert.equal(estimateWithoutWeight.bodyFatPercent, expectedPercent);
    assert.equal(estimateWithoutWeight.bmi, null);
    assert.equal(estimateWithoutWeight.leanMass, null);
    assert.equal(estimateWithoutWeight.fatMass, null);
  }

  const maleWithoutHips = calculateNavyBodyFat({
    biologicalSex: "male",
    height: 172.5,
    neck: 38,
    waist: 84,
    bodyMeasurementUnit: "cm",
  });
  assert.equal(maleWithoutHips, cases[0].expectedPercent);

  assert.equal(calculateNavyBodyFat({
    biologicalSex: "female",
    height: 165,
    neck: 32,
    waist: 75,
    bodyMeasurementUnit: "cm",
  }), null);
  assert.equal(calculateNavyBodyFat({
    biologicalSex: "female",
    height: 165,
    neck: 32,
    waist: 75,
    hips: 100,
    bodyMeasurementUnit: "cm",
  }), cases[1].expectedPercent);
});

test("body calculator interfaces expose unit-aware labels and prefilled values", () => {
  const web = readFileSync(
    new URL("../../../artifacts/fitness-tracker/src/pages/body.tsx", import.meta.url),
    "utf8",
  );
  const mobile = readFileSync(
    new URL("../../../artifacts/fitness-tracker-mobile/app/(tabs)/body.tsx", import.meta.url),
    "utf8",
  );

  for (const [platform, source] of [["web", web], ["mobile", mobile]]) {
    assert.match(source, /getWeightUnit\(profile\)/, `${platform} reads the weight preference`);
    assert.match(source, /getBodyMeasurementUnit\(profile\)/, `${platform} reads the measurement preference`);
    assert.match(source, /fromMetricWeight\([^,]+,\s*weightUnit\)/, `${platform} converts saved weights`);
    assert.match(source, /fromMetricLength\([^,]+,\s*bodyMeasurementUnit\)/, `${platform} converts saved lengths`);
    assert.match(source, /fromMetricLength\(profile\.heightCm,\s*bodyMeasurementUnit\)/, `${platform} prefills profile height`);
    assert.match(source, /fromMetricWeight\((?:latest|current)\??\.weight,\s*weightUnit\)/, `${platform} prefills latest weight`);
    assert.match(source, /(?:latest|current)\??\.neck/, `${platform} prefills latest neck`);
    assert.match(source, /(?:latest|current)\??\.waist/, `${platform} prefills latest waist`);
    assert.match(source, /(?:latest|current)\??\.hips/, `${platform} prefills latest hips`);
    assert.match(source, /calculator-\$\{key\}/, `${platform} labels calculator inputs for UI tests`);
    assert.match(source, /calc\.sex\s*===\s*"female"[\s\S]{0,100}hips/, `${platform} shows hips for the female equation`);
    assert.match(source, /Sex for equation/, `${platform} labels the formula sex choice`);
    assert.match(source, /Height/, `${platform} labels height`);
    assert.match(source, /Weight/, `${platform} labels weight`);
    assert.match(source, /Neck/, `${platform} labels neck`);
    assert.match(source, /Waist/, `${platform} labels waist`);
  }

  assert.match(web, /\{unit\}/, "web shows the selected unit beside calculator labels");
  assert.match(mobile, /label=\{label\}\s+unit=\{unit\}/, "mobile shows the selected unit beside calculator labels");
  assert.match(web, /weightUnit,\s*bodyMeasurementUnit,\s*height:/, "web passes independent unit preferences to the calculator");
  assert.match(mobile, /weightUnit,bodyMeasurementUnit,height:/, "mobile passes independent unit preferences to the calculator");
});
