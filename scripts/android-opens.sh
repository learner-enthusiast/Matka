#!/bin/bash
# Installs a signed app on a fresh emulator and opens it, as a phone would.
#   scripts/android-opens.sh matka.apk com.example.app "a text on its first screen"
# Meant for GitHub's Linux machines, which bring the Android tools and KVM.
set -euo pipefail
apk=$1 app=$2 text=$3
image="system-images;android-34;google_apis;x86_64"
tools=$ANDROID_HOME/cmdline-tools/latest/bin
# The two tools below do not agree on a folder by themselves.
export ANDROID_AVD_HOME=$HOME/.android/avd
mkdir -p "$ANDROID_AVD_HOME"
adb=$ANDROID_HOME/platform-tools/adb
echo 'KERNEL=="kvm", GROUP="kvm", MODE="0666", OPTIONS+="static_node=kvm"' |
  sudo tee /etc/udev/rules.d/99-kvm.rules >/dev/null
sudo udevadm control --reload-rules
sudo udevadm trigger --name-match=kvm
(yes || true) | "$tools/sdkmanager" --install emulator platform-tools "$image" >/dev/null
echo no | "$tools/avdmanager" create avd -f -n matka -k "$image" -d pixel_6 >/dev/null
"$ANDROID_HOME/emulator/emulator" -avd matka -no-window -no-audio -no-boot-anim \
  -no-snapshot -gpu swiftshader_indirect -memory 3072 >emulator.log 2>&1 &
emulator=$! booted=
trap 'kill "$emulator" 2>/dev/null || true' EXIT
for _ in {1..150}; do
  kill -0 "$emulator" 2>/dev/null || break
  [[ $("$adb" -e shell getprop sys.boot_completed 2>/dev/null || true) == 1* ]] && booted=1 && break
  sleep 2
done
if [[ ! $booted ]]; then
  echo "The emulator did not start"
  tail -40 emulator.log
  exit 1
fi
"$adb" install -r "$apk"
"$adb" logcat -c
"$adb" shell monkey -p "$app" -c android.intent.category.LAUNCHER 1 >/dev/null
found=
for _ in {1..30}; do
  sleep 3
  "$adb" shell uiautomator dump /sdcard/screen.xml >/dev/null 2>&1 || continue
  if "$adb" shell cat /sdcard/screen.xml | grep -qF "$text"; then found=1; break; fi
done
"$adb" exec-out screencap -p >screen.png || true
if [[ ! $found ]] || ! "$adb" shell pidof "$app" >/dev/null; then
  echo "The app did not show \"$text\""
  "$adb" shell cat /sdcard/screen.xml | grep -o 'text="[^"]\+"' | head -30 || true
  "$adb" logcat -d -b crash | tail -60
  exit 1
fi
echo "The app opens and shows \"$text\""
