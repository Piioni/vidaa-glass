#!/bin/sh
# IPv6 firewall for the U7Q PRO. The vendor filters IPv4 only (FIREWALL_IN_EULAON) and leaves
# ip6tables empty, so every listener (root SSH 8008, MQTT 36669, ...) is reachable over the TV's
# global IPv6 address. Idempotent: run by the postinst at every boot (`/bin/sh firewall.sh`).
IP6=/basic/bin/iptables/ip6tables

# Inbound: the vendor's own IPv4 allow-list minus 8008 (root SSH) and 36669 (MQTT); drop the rest.
TCP="4635,4636,4637,4990,5000,5001,6000,6030,7000,10205,11669,11679,16669,18400,51048
1025,2012,3366,3367,7236,8086,9080,9226,9227,9573,13452,18001,22321,26642,44642
4430,7685,8009,8443,10480,20000,20003,56789,7001:7014"
UDP="67,68,319,320,1900,5020,5353,6000,6001,6002,6003,6011,6020,19400,36671
9,1902,5353,5540,5552,5640,5650,8087,12328,12329,13999,15550
15551,40123,53530,137,20000,49156,7001:7012,7013,7014"

$IP6 -N ALV_IN6 2>/dev/null
$IP6 -F ALV_IN6
$IP6 -A ALV_IN6 -i lo -j RETURN
$IP6 -A ALV_IN6 -m conntrack --ctstate RELATED,ESTABLISHED -j RETURN
$IP6 -A ALV_IN6 -p ipv6-icmp -j RETURN
$IP6 -A ALV_IN6 -p udp --dport 546 -j RETURN
for p in $TCP; do $IP6 -A ALV_IN6 -p tcp -m multiport --dports "$p" -j RETURN; done
for p in $UDP; do $IP6 -A ALV_IN6 -p udp -m multiport --dports "$p" -j RETURN; done
$IP6 -A ALV_IN6 -j DROP
$IP6 -C INPUT -j ALV_IN6 2>/dev/null || $IP6 -I INPUT 1 -j ALV_IN6

# Outbound: the IPv6 side of ALV_BLOCK. ACR (HamService, uid 329) keeps local IPC only;
# telemetry hosts with AAAA records (recommend-ui-eu/traffic-ui.vidaahub.com, resolved 2026-12-01);
# DoH over IPv6 (dns.google, chrome.cloudflare-dns.com).
$IP6 -N ALV_BLOCK6 2>/dev/null
$IP6 -F ALV_BLOCK6
$IP6 -A ALV_BLOCK6 -m owner --uid-owner 329 -o lo -j RETURN
$IP6 -A ALV_BLOCK6 -m owner --uid-owner 329 -j REJECT
for a in 2603:1020:c01:e::16 2803:f800:53::3 2a06:98c1:52::3; do $IP6 -A ALV_BLOCK6 -d $a -j REJECT; done
for a in 2001:4860:4860::8888 2001:4860:4860::8844; do $IP6 -A ALV_BLOCK6 -d $a -p tcp --dport 443 -j REJECT; done
$IP6 -C OUTPUT -j ALV_BLOCK6 2>/dev/null || $IP6 -I OUTPUT 1 -j ALV_BLOCK6

echo "ALV_IN6 rules: $($IP6 -S ALV_IN6 | grep -c -- '-A'), ALV_BLOCK6 rules: $($IP6 -S ALV_BLOCK6 | grep -c -- '-A')"
