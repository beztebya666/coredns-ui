# Optional: TLS + authentication for the coredns-ui ingress

These are **provided as a ready-to-use capability but NOT applied** (per request).
The app currently serves over plain HTTP behind Traefik. Apply the steps below
when you want HTTPS and/or a login prompt.

## 1. TLS (HTTPS)

Generate a self-signed cert (or use cert-manager / your CA) and create a TLS secret:

```bash
# self-signed for coredns-ui.local (lab)
openssl req -x509 -nodes -newkey rsa:2048 -days 365 \
  -keyout tls.key -out tls.crt -subj "/CN=coredns-ui.local"

kubectl -n coredns-ui create secret tls coredns-ui-tls \
  --cert=tls.crt --key=tls.key
```

Then apply the TLS-enabled ingress:

```bash
kubectl apply -f deploy/security/tls-ingress.yaml
```

Traefik will serve https on node port 443. (For a real CA, use cert-manager and
an `Issuer`/`ClusterIssuer` instead of the self-signed secret.)

## 2. Basic authentication (login prompt)

Traefik enforces auth via a **Middleware** (CRD). Enable the CRD provider and apply
the middleware:

```bash
# 1) allow Traefik to read its CRDs (add to the traefik Deployment args):
#    --providers.kubernetescrd=true
#    (also apply the Traefik CRDs + extra RBAC if not present)

# 2) create the htpasswd secret (user: admin)
htpasswd -nbB admin 'change-me' | base64    # put the result in basic-auth.yaml

kubectl apply -f deploy/security/basic-auth.yaml
```

`basic-auth.yaml` defines a `Middleware` and references it from the ingress via the
annotation `traefik.ingress.kubernetes.io/router.middlewares: coredns-ui-auth@kubernetescrd`.

## 3. OIDC / SSO

For production SSO, front the ingress with **oauth2-proxy** (or Traefik forward-auth)
pointing at your IdP (Keycloak/Okta/Google). oauth2-proxy runs as a sidecar/Deployment
and Traefik forward-auth middleware delegates to it. Not included here — wire it to
your IdP when needed.
