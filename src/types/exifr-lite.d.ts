// exifr's lite deep import ships no types (types live at the package root).
declare module "exifr/dist/lite.esm.mjs" {
  import exifr from "exifr";
  export * from "exifr";
  export default exifr;
}
