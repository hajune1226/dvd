# src/의 파일을 합쳐 루트 index.html을 만듭니다: python3 src/build.py
import os
d=os.path.dirname(os.path.abspath(__file__))
s=open(os.path.join(d,'shell.html'),encoding='utf-8').read()
s=s.replace('/*DATA*/',open(os.path.join(d,'data.js'),encoding='utf-8').read()).replace('/*GAME*/',open(os.path.join(d,'game.js'),encoding='utf-8').read())
open(os.path.join(d,'..','index.html'),'w',encoding='utf-8').write(s)
