"""Offline QR labels for short Relay links. Version 3-L, byte mode, mask 0.

The fixed format fits 53 bytes (Relay links need at most 43). One block has
55 data bytes and 15 check bytes. No equipment details leave this computer.
"""
from itertools import cycle, islice

SIZE = 29


def multiply(a, b):
    """Byte multiplication in the QR Reed-Solomon field."""
    result = 0
    while b:
        if b & 1:
            result ^= a
        a <<= 1
        if a & 256:
            a ^= 0x11D
        b >>= 1
    return result


def codewords(link):
    payload = link.encode('ascii')
    if len(payload) > 53:
        raise ValueError('Equipment link too long.')
    # Four mode bits, eight length bits, payload, four terminator bits.
    data = bytearray.fromhex(f'4{len(payload):02x}{payload.hex()}0')
    data.extend(islice(cycle([0xEC, 0x11]), 55 - len(data)))

    # Multiply the factors (x + alpha^i), then divide to obtain the parity bytes.
    generator = [1]
    root = 1
    for _ in range(15):
        generator.append(0)
        for i in range(len(generator) - 1, 0, -1):
            generator[i] ^= multiply(generator[i-1], root)
        root = multiply(root, 2)
    block = data + bytes(15)
    for i in range(len(data)):
        factor = block[i]
        for j, coefficient in enumerate(generator):
            block[i+j] ^= multiply(factor, coefficient)
    return data + block[-15:]


def qr_matrix(link):
    grid = [[None] * SIZE for _ in range(SIZE)]
    for i in range(SIZE):
        grid[6][i] = grid[i][6] = i % 2 == 0
    for cx, cy in [(3, 3), (25, 3), (3, 25)]:
        for y in range(max(0, cy-4), min(SIZE, cy+5)):
            for x in range(max(0, cx-4), min(SIZE, cx+5)):
                grid[y][x] = max(abs(x-cx), abs(y-cy)) in (0, 1, 3)
    for y in range(20, 25):
        for x in range(20, 25):
            grid[y][x] = max(abs(x-22), abs(y-22)) != 1

    # Two copies of the format bits for error correction L and mask 0.
    for i in range(15):
        dark = bool(0x77C4 & (1 << i))
        if i < 8:
            grid[i if i < 6 else i+1][8] = grid[8][SIZE-1-i] = dark
        else:
            grid[8][7 if i == 8 else 14-i] = grid[SIZE-15+i][8] = dark
    grid[SIZE-8][8] = True

    # Fill column pairs in alternating directions, skipping reserved cells.
    bits = iter(''.join(f'{byte:08b}' for byte in codewords(link)) + '0000000')
    upward = True
    for right in range(SIZE-1, 0, -2):
        if right <= 6:
            right -= 1
        for y in (reversed(range(SIZE)) if upward else range(SIZE)):
            for x in (right, right-1):
                if grid[y][x] is None:
                    grid[y][x] = (next(bits) == '1') ^ ((x+y) % 2 == 0)
        upward = not upward
    return grid


def qr_svg(link):
    # Keep a white quiet zone of four modules on all sides.
    path = ''.join(f'M{x} {y}h1v1h-1z' for y, row in enumerate(qr_matrix(link))
                   for x, dark in enumerate(row) if dark)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="296" height="296" '
            f'viewBox="-4 -4 37 37" shape-rendering="crispEdges">'
            f'<rect x="-4" y="-4" width="37" height="37" fill="white"/>'
            f'<path d="{path}"/></svg>').encode('ascii')
