// The Reflect metadata polyfill that tsyringe (werift's @peculiar/x509) checks
// for when it loads. x509 imports it itself, but once the bundler wraps x509
// for a lazy import(), it runs x509's ESM imports (tsyringe) before its
// CommonJS one (this polyfill), and the compiled sidecar dies at boot (CH-345).
import 'reflect-metadata'
