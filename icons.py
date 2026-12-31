"""Generate the two install icon sizes from the Relay pulse path."""
from functools import lru_cache
import struct
import zlib


@lru_cache(maxsize=2)
def png(size):
    def chunk(kind,body):
        return struct.pack('>I',len(body))+kind+body+struct.pack('>I',zlib.crc32(kind+body))
    points=[(16,50),(34,50),(43,27),(56,73),(65,50),(84,50)]
    row=bytearray(b'\0'+bytes((7,93,91))*size)
    pixels=[row.copy() for _ in range(size)]
    for (x,y),(a,b) in zip(points,points[1:]):
        for step in range(size+1):
            cx=(x*size+(a-x)*step)/100
            cy=(y*size+(b-y)*step)/100
            radius=size*.035
            for j in range(int(cy-radius)+1,int(cy+radius)+1):
                dx=max(0,radius**2-(j-cy)**2)**.5
                left,right=int(cx-dx),int(cx+dx)+1
                pixels[j][1+left*3:1+right*3]=bytes((165,255,223))*(right-left)
    return (b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',size,size,8,2,0,0,0))+
            chunk(b'IDAT',zlib.compress(b''.join(pixels)))+chunk(b'IEND',b''))
