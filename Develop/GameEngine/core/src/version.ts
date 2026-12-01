// 骨架版本号。动接口升主版本，加能力升次版本，修毛病升补丁号。
export const CORE_VERSION = '0.5.0';

/** 模块声明的「至少要哪个骨架版本」和当前骨架配不配：主版本相同，且次版本不比骨架新。 */
export function fitsCore(wanted: string): boolean {
  const [wMajor, wMinor] = wanted.split('.').map(Number);
  const [cMajor, cMinor] = CORE_VERSION.split('.').map(Number);
  return wMajor === cMajor && wMinor <= cMinor;
}
