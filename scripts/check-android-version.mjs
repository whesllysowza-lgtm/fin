import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function checkAndroidVersion(gradle, badging, refs) {
  const codes = [...gradle.matchAll(/^\s*versionCode\s+(\d+)\s*$/gm)];
  const names = [...gradle.matchAll(/^\s*versionName\s+"(\d+(?:\.\d+)+)"\s*$/gm)];
  if (codes.length !== 1 || names.length !== 1) {
    throw new Error("Declare exatamente um versionCode e um versionName no Gradle.");
  }

  const code = Number(codes[0][1]);
  const name = names[0][1];
  if (!Number.isInteger(code) || code < 1 || code > 2_100_000_000) {
    throw new Error("versionCode fora do intervalo aceito.");
  }

  const manifest = badging.match(/^package: name='com\.whesllysowza\.financaspremium' versionCode='(\d+)' versionName='([^']+)'/m);
  if (!manifest || Number(manifest[1]) !== code || manifest[2] !== name) {
    throw new Error("O pacote ou a versão do APK diverge da configuração do Gradle.");
  }

  const latest = refs.split(/\r?\n/).reduce((maximum, ref) => {
    const match = ref.match(/^refs\/tags\/android-v(\d+)$/);
    return match ? Math.max(maximum, Number(match[1])) : maximum;
  }, 0);
  if (code <= latest) {
    throw new Error(`versionCode ${code} precisa superar a maior tag Android (${latest}).`);
  }

  return { code, name };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [gradle, badging, refs] = process.argv.slice(2).map(path => readFileSync(path, "utf8"));
  const { code, name } = checkAndroidVersion(gradle, badging, refs);
  process.stdout.write(`ANDROID_VERSION_CODE=${code}\nANDROID_VERSION_NAME=${name}\n`);
}
