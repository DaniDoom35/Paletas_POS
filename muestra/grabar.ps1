$ErrorActionPreference="Stop"
node muestra/video.mjs
if ($LASTEXITCODE) {throw "Falló el recorrido"}
ffmpeg -v error -y -i muestra-local/rec.webm -vf "pad=1280:800:0:0:color=0x123f40,subtitles=muestra-local/guion.srt:force_style='FontName=Arial,FontSize=10,Bold=1,PrimaryColour=&H00FFFFFF,Outline=0,Shadow=0,MarginV=13'" -c:v libx264 -pix_fmt yuv420p -crf 19 -movflags +faststart muestra-local/Recorrido.mp4
