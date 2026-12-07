#!/bin/sh
set -eu
# Build the local-file codecs used by the worker from Debian's signed source archive.
# The runtime only receives the two tools and x264, without a desktop media stack.
sed 's/^Types: deb$/Types: deb deb-src/' /etc/apt/sources.list.d/debian.sources > /tmp/sources
mv /tmp/sources /etc/apt/sources.list.d/debian.sources
apt-get update -qq
apt-get install -y --no-install-recommends gcc make libc6-dev nasm pkg-config libx264-dev dpkg-dev xz-utils
cd /tmp
apt-get source ffmpeg
cd ffmpeg-*/
./configure --disable-everything --disable-autodetect --disable-doc --disable-debug --disable-ffplay \
  --enable-small --enable-gpl --enable-libx264 --enable-ffmpeg --enable-ffprobe \
  --enable-protocol=file,pipe --enable-demuxer=mov,matroska --enable-muxer=hls,mpegts,image2 \
  --enable-decoder=h264,hevc,vp8,vp9,av1,mpeg4,aac,mp3,opus,vorbis,pcm_s16le \
  --enable-encoder=libx264,aac,mjpeg --enable-parser=h264,hevc,mpeg4video,aac,mpegaudio,vp8,vp9,opus \
  --enable-filter=scale,format,aformat,aresample,null,anull,transpose,hflip,vflip,crop,pad,setsar \
  --enable-bsf=h264_mp4toannexb,aac_adtstoasc
make -j4 ffmpeg ffprobe
mkdir -p /out/notices
cp debian/copyright /out/notices/ffmpeg
cp /usr/share/doc/libx264-dev/copyright /out/notices/x264
cp ffmpeg ffprobe /out/
cp -L /usr/lib/*/libx264.so.* /out/
