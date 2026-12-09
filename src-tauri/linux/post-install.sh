#!/bin/sh
# Après installation (.deb et .rpm) : types de fichiers et associations pris en compte tout de suite.
# Debian et Fedora le font aussi par leurs déclencheurs ; sans effet si les outils manquent.
command -v update-mime-database >/dev/null 2>&1 && update-mime-database /usr/share/mime >/dev/null 2>&1
command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database -q /usr/share/applications >/dev/null 2>&1
exit 0
