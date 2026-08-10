#!/usr/bin/env python3
"""打包 Chrome 扩展为 .crx（CRX3 格式，与 Chromium 官方 crx_creator.cc 一致）。

签名方案（来自 Chromium components/crx_file/crx_creator.cc）:
    signed_header_data = SignedData{ crx_id = sha256(pubkey)[:16] }  (仅含 crx_id)
    signature = RSA-PKCS1v1.5-SHA256(
        "CRX3 SignedData\0" + int32_le(len(signed_header_data)) + signed_header_data + ZIP payload
    )
    header = CrxFileHeader{
        sha256_with_rsa = AsymmetricKeyProof{ public_key = SPKI-DER, signature = sig },
        signed_header_data = signed_header_data,
    }
    文件 = "Cr24" + u32(3) + u32(len(header)) + header + ZIP payload

用法:
    python3 tools/pack_crx.py                # 打包 src/ -> dist/deepseek-translator.crx
    python3 tools/pack_crx.py --zip          # 只生成 .zip
    python3 tools/pack_crx.py --key=my.pem   # 指定已有私钥（.pem），否则自动生成

依赖: cryptography（已确认系统已安装）
"""

import argparse
import hashlib
import os
import struct
import subprocess
import sys

try:
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import padding, rsa
except ImportError:
    sys.exit("需要 cryptography 库，请先安装: pip3 install cryptography")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "src")
DIST = os.path.join(ROOT, "dist")
DEFAULT_KEY = os.path.join(ROOT, "deepseek-translator.pem")
OUT_CRX = os.path.join(DIST, "deepseek-translator.crx")
OUT_ZIP = os.path.join(DIST, "deepseek-translator.zip")

SIGNATURE_CONTEXT = b"CRX3 SignedData\x00"


def load_or_create_key(path):
    if os.path.exists(path):
        with open(path, "rb") as f:
            return serialization.load_pem_private_key(f.read(), password=None)
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    pem = key.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    )
    with open(path, "wb") as f:
        f.write(pem)
    os.chmod(path, 0o600)
    print(f"已生成新的私钥: {path}")
    return key


def public_key_der(key):
    return key.public_key().public_bytes(
        serialization.Encoding.DER,
        serialization.PublicFormat.SubjectPublicKeyInfo,
    )


def extension_id_from_key(pub_der):
    """Chrome 扩展 ID = sha256(pubkey) 前 128 位映射到 a-p（32 字符）。"""
    digest = hashlib.sha256(pub_der).digest()
    out = []
    for byte in digest[:16]:
        out.append(chr(ord("a") + (byte >> 4)))
        out.append(chr(ord("a") + (byte & 0x0F)))
    return "".join(out)


def varint(n):
    out = bytearray()
    while True:
        b = n & 0x7F
        n >>= 7
        if n:
            out.append(b | 0x80)
        else:
            out.append(b)
            break
    return bytes(out)


def proto_bytes(field, data):
    return varint((field << 3) | 2) + varint(len(data)) + data


def build_crx3(payload, key):
    """构造 CRX3 文件，字节级复刻 Chromium 官方输出。"""
    pub_der = public_key_der(key)

    # SignedData 只含 crx_id = sha256(pubkey) 前 16 字节（原始字节，非 a-p 编码）
    crx_id = hashlib.sha256(pub_der).digest()[:16]
    signed_header_data = proto_bytes(1, crx_id)

    # 签名内容: context + int32le(len) + signed_data + payload
    size_bytes = struct.pack("<i", len(signed_header_data))
    to_sign = SIGNATURE_CONTEXT + size_bytes + signed_header_data + payload
    signature = key.sign(to_sign, padding.PKCS1v15(), hashes.SHA256())

    # AsymmetricKeyProof: public_key(1) + signature(2)，作为 sha256_with_rsa(2)
    proof = proto_bytes(1, pub_der) + proto_bytes(2, signature)
    header = proto_bytes(2, proof) + proto_bytes(10000, signed_header_data)

    out = bytearray()
    out += b"Cr24"
    out += struct.pack("<I", 3)
    out += struct.pack("<I", len(header))
    out += header
    out += payload
    return bytes(out), extension_id_from_key(pub_der)


def make_zip(src_dir, out_zip):
    """用系统 zip 命令生成扩展 zip（保持 manifest 在根目录）。"""
    if os.path.exists(out_zip):
        os.remove(out_zip)
    subprocess.run(
        ["zip", "-r", "-q", "-X", out_zip, "."],
        cwd=src_dir,
        check=True,
    )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--zip", action="store_true", help="仅生成 zip")
    ap.add_argument("--key", default=DEFAULT_KEY, help="私钥路径")
    args = ap.parse_args()

    os.makedirs(DIST, exist_ok=True)
    make_zip(SRC, OUT_ZIP)
    print(f"生成: {OUT_ZIP}")
    if args.zip:
        return 0

    key = load_or_create_key(args.key)
    with open(OUT_ZIP, "rb") as f:
        payload = f.read()
    crx, ext_id = build_crx3(payload, key)
    with open(OUT_CRX, "wb") as f:
        f.write(crx)
    print(f"生成: {OUT_CRX} ({len(crx)} 字节)")
    print(f"扩展 ID: {ext_id}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
