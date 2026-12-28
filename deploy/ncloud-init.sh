#!/bin/bash
exec > /var/log/dinojam-setup.log 2>&1
curl -fsSL --retry 30 --retry-delay 10 --retry-all-errors https://raw.githubusercontent.com/SpongeBaeb/Dino-Game-2P/master/deploy/setup.sh -o /root/dinojam-setup.sh
bash /root/dinojam-setup.sh
