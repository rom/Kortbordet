// Package web holds the browser client, embedded into the server binary.
// Only the listed top-level entries are embedded (web/dev and other
// development files are not). Files whose names start with "." or "_" are
// skipped by go:embed.
package web

import "embed"

// FS is the embedded client; index.html is at its root.
//
//go:embed index.html manifest.webmanifest css js i18n vendor img
var FS embed.FS
