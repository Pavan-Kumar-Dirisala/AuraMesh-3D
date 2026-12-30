#!/bin/sh
# run after "npx cap add android" or "npx cap add ios"
M=android/app/src/main/AndroidManifest.xml
if [ -f $M ] && ! grep -q CAMERA $M; then
  sed -i.bak 's|</manifest>|<uses-permission android:name="android.permission.CAMERA"/><uses-permission android:name="android.permission.RECORD_AUDIO"/><uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS"/></manifest>|' $M && rm $M.bak
fi
P=ios/App/App/Info.plist
if [ -f $P ]; then
  /usr/libexec/PlistBuddy -c "Add :NSCameraUsageDescription string 'Scan the host QR code'" $P
  /usr/libexec/PlistBuddy -c "Add :NSMicrophoneUsageDescription string 'Hear the sync chirp'" $P
fi
