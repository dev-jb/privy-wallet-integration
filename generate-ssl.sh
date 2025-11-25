#!/bin/bash

# Generate self-signed SSL certificate for IP address
# Usage: ./generate-ssl.sh <IP_ADDRESS>

IP_ADDRESS=${1:-"127.0.0.1"}

echo "Generating SSL certificate for IP: $IP_ADDRESS"

# Create certs directory if it doesn't exist
mkdir -p certs

# Generate private key
openssl genrsa -out certs/server.key 2048

# Generate certificate signing request
openssl req -new -key certs/server.key -out certs/server.csr -subj "/CN=$IP_ADDRESS"

# Create certificate with IP SAN (Subject Alternative Name)
cat > certs/server.conf <<EOF
[req]
distinguished_name = req_distinguished_name
req_extensions = v3_req
prompt = no

[req_distinguished_name]
CN = $IP_ADDRESS

[v3_req]
keyUsage = keyEncipherment, dataEncipherment
extendedKeyUsage = serverAuth
subjectAltName = @alt_names

[alt_names]
IP.1 = $IP_ADDRESS
EOF

# Generate self-signed certificate
openssl x509 -req -in certs/server.csr -signkey certs/server.key -out certs/server.crt -days 365 -extensions v3_req -extfile certs/server.conf

echo "Certificate generated successfully!"
echo "Certificate: certs/server.crt"
echo "Private Key: certs/server.key"
echo ""
echo "Note: Browsers will show a security warning for self-signed certificates."
echo "You'll need to accept the certificate in your browser to proceed."

