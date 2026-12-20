# Kortbordet build helpers.
VERSION ?= $(shell git describe --tags --always --dirty 2>/dev/null || echo dev)
BIN     := bin/kortbordet
GOFLAGS := -trimpath -buildvcs=false
LDFLAGS := -s -w -X main.version=$(VERSION)
PORT    ?= 8080
CERTDIR ?= tls

# The release binary is built without cgo: the sandbox needs
# syscall.AllThreadsSyscall, which only works in cgo-free binaries, and the
# result is a fully static executable. The race detector needs cgo, so
# 'make test' enables cgo for the race run and then runs the sandbox tests
# once more without it.

.PHONY: all build run test jstest vet lint fmt certs install uninstall screenshots clean

all: build

build:
	CGO_ENABLED=0 go build $(GOFLAGS) -ldflags '$(LDFLAGS)' -o $(BIN) ./cmd/kortbordet

# serve the client from ./web (edits show up without rebuilding)
run: build
	$(BIN) -port $(PORT) -web-dir web -data-dir data -log-level debug

test:
	CGO_ENABLED=1 go test -race ./...
	CGO_ENABLED=0 go test -count=1 ./internal/sandbox
	@if command -v node >/dev/null; then $(MAKE) --no-print-directory jstest; else echo "node not installed, skipping JS tests"; fi

# rules engine, art and music composer tests (Node 18+)
jstest:
	node --test $(wildcard web/js/games/*.test.mjs web/js/audio/*.test.mjs web/js/art/*/*.test.mjs web/js/*.test.mjs)

# also vet for arm64 and macOS, so Linux/arch specific code stays behind
# build tags
vet:
	go vet ./...
	GOARCH=arm64 go vet ./...
	GOOS=darwin GOARCH=arm64 go vet ./...

lint: vet
	@out=$$(gofmt -l cmd internal web); if [ -n "$$out" ]; then echo "gofmt needed:"; echo "$$out"; exit 1; fi
	@if command -v shellcheck >/dev/null; then shellcheck scripts/*.sh deploy/selinux/build.sh; \
	else echo "shellcheck not installed, skipping shell lint"; fi

fmt:
	gofmt -w cmd internal web

certs:
	scripts/gen-selfsigned-cert.sh -o $(CERTDIR)

install: build
	sudo scripts/install.sh -b $(BIN)

uninstall:
	sudo scripts/install.sh --uninstall

# README screenshots (needs node and a browser; see scripts/screenshots.mjs)
screenshots: build
	node scripts/screenshots.mjs

clean:
	rm -f $(BIN)
	-rmdir bin 2>/dev/null
