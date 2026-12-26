FROM alpine:edge@sha256:2dea97a48e36f00d50cb2bb9dda99384da355affd1e2041e85dcf20321d9cc83

ARG I2PD_VERSION=3.0.0.1-r0

RUN apk add --no-cache i2pd=${I2PD_VERSION}

USER i2pd
ENTRYPOINT ["i2pd"]
CMD ["--conf=/etc/i2pd/i2pd.conf", "--datadir=/var/lib/i2pd"]
