# Video encoder

Video export runs FFmpeg as a separate local process. The application bundles ffmpeg-static 5.3.0 and its platform binary, with the supplied license and build README.

- FFmpeg: https://ffmpeg.org/
- FFmpeg source: https://git.ffmpeg.org/ffmpeg.git
- Binary wrapper and distribution: https://github.com/eugeneware/ffmpeg-static
- Windows binary producer and corresponding build/source links: https://www.gyan.dev/ffmpeg/builds/
- Bundled GPL license and exact build configuration: resources/app.asar.unpacked/node_modules/ffmpeg-static/ffmpeg.exe.LICENSE and ffmpeg.exe.README.

The encoder is unmodified. It is invoked without a shell, processes local user-selected media, and does not send files to a service.
