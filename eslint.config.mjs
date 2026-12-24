import globals from "globals";
export default [
  { files: ["**/ui/*.js"], languageOptions: { sourceType: "script", globals: { ...globals.browser, JSZip: "readonly" } }, rules: { "no-undef": "error", "no-unused-vars": "warn" } },
  { files: ["**/*.js"], ignores: ["**/ui/*.js"], languageOptions: { sourceType: "commonjs", globals: { ...globals.node } }, rules: { "no-undef": "error", "no-unused-vars": "warn" } },
];
