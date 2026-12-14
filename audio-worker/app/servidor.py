"""Sobe o uvicorn num socket que atende IPv6 e IPv4 ao mesmo tempo.

`uvicorn --host ::` atende só IPv6 (o asyncio liga IPV6_V6ONLY). A rede privada do Railway
usa IPv6 e, nos ambientes novos, também IPv4: o socket dual-stack cobre os dois casos.
"""

from __future__ import annotations

import logging
import os
import socket

import uvicorn

from .logs import CONFIG as CONFIG_DE_LOGS

log = logging.getLogger("audio-worker")


def abrir_socket(porta: int) -> socket.socket:
    if socket.has_dualstack_ipv6():
        try:
            return socket.create_server(("::", porta), family=socket.AF_INET6, dualstack_ipv6=True)
        except OSError as erro:
            log.warning("IPv6 indisponível (%s); atendendo só IPv4", erro)
    return socket.create_server(("0.0.0.0", porta))


def main() -> None:
    porta = int(os.environ.get("PORT", "8000"))
    sock = abrir_socket(porta)
    servidor = uvicorn.Server(uvicorn.Config("app.main:app", log_level="info", log_config=CONFIG_DE_LOGS))
    servidor.run(sockets=[sock])


if __name__ == "__main__":
    main()
