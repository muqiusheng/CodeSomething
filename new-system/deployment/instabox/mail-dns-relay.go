package main

import (
	"context"
	"errors"
	"log"
	"net"
	"net/http"
	"os"
	"regexp"
	"time"
)

var dnsName = regexp.MustCompile(`^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.){2,}$`)

func notFound(err error) bool {
	var dnsErr *net.DNSError
	return errors.As(err, &dnsErr) && dnsErr.IsNotFound
}

func check(w http.ResponseWriter, r *http.Request) {
	domain := r.URL.Query().Get("domain")
	if len(domain) > 254 || !dnsName.MatchString(domain) {
		w.WriteHeader(http.StatusBadRequest)
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 2500*time.Millisecond)
	defer cancel()
	mx, err := net.DefaultResolver.LookupMX(ctx, domain)
	if len(mx) > 0 {
		for _, record := range mx {
			if record.Host != "." {
				w.WriteHeader(http.StatusNoContent)
				return
			}
		}
		w.WriteHeader(http.StatusNotFound)
		return
	}
	if err != nil && !notFound(err) {
		w.WriteHeader(http.StatusServiceUnavailable)
		return
	}

	// Without explicit MX records, SMTP can deliver to the domain's own address.
	addresses, err := net.DefaultResolver.LookupIPAddr(ctx, domain)
	switch {
	case len(addresses) > 0:
		w.WriteHeader(http.StatusNoContent)
	case err == nil || notFound(err):
		w.WriteHeader(http.StatusNotFound)
	default:
		w.WriteHeader(http.StatusServiceUnavailable)
	}
}

func main() {
	file := os.NewFile(3, "mail-dns.sock")
	listener, err := net.FileListener(file)
	file.Close()
	if err != nil {
		log.Fatal(err)
	}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /check", check)
	server := &http.Server{
		Handler:           mux,
		ReadHeaderTimeout: 2 * time.Second,
		WriteTimeout:      4 * time.Second,
		IdleTimeout:       5 * time.Second,
	}
	log.Fatal(server.Serve(listener))
}
