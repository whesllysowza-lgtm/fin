import test from "node:test";
import assert from "node:assert/strict";
import { checkAndroidVersion } from "../scripts/check-android-version.mjs";

const gradle = 'versionCode 70\nversionName "1.59"';
const apk = "package: name='com.whesllysowza.financaspremium' versionCode='70' versionName='1.59'";

test("APK metadata supplies the artifact and release version", () => {
  assert.deepEqual(checkAndroidVersion(gradle, apk, "refs/tags/android-v69\nrefs/tags/android-v999-beta"), { code: 70, name: "1.59" });
});

test("reject repeated and non-monotonic versions", () => {
  assert.throws(() => checkAndroidVersion(gradle, apk, "refs/tags/android-v70"), /precisa superar/);
  assert.throws(() => checkAndroidVersion(gradle, apk, "refs/tags/android-v72\nrefs/tags/android-v61"), /precisa superar/);
});

test("reject mismatched APK version and package before distribution", () => {
  assert.throws(() => checkAndroidVersion(gradle, apk.replace("70", "71"), ""), /diverge/);
  assert.throws(() => checkAndroidVersion(gradle, apk.replace("1.59", "1.60"), ""), /diverge/);
  assert.throws(() => checkAndroidVersion(gradle, apk.replace("financaspremium", "finance"), ""), /diverge/);
});
