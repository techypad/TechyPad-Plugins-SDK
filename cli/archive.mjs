import { crc32 } from 'node:zlib'

// shortcut: ZIP store mode for the two bounded ASCII-named files. Use a
// maintained ZIP library before accepting arbitrary assets or large archives.
export function archive(files) {
  const entries = []
  const directory = []
  let offset = 0
  for (const [path, bytes] of Object.entries(files)) {
    const name = Buffer.from(path)
    const header = Buffer.alloc(30)
    header.writeUInt32LE(0x04034b50)
    header.writeUInt16LE(20, 4)
    header.writeUInt16LE(33, 12) // 1980-01-01 for reproducible packages
    header.writeUInt32LE(crc32(bytes), 14)
    header.writeUInt32LE(bytes.length, 18)
    header.writeUInt32LE(bytes.length, 22)
    header.writeUInt16LE(name.length, 26)
    entries.push(header, name, bytes)

    const record = Buffer.alloc(46)
    record.writeUInt32LE(0x02014b50)
    record.writeUInt16LE(20, 4)
    header.copy(record, 6, 4)
    record.writeUInt32LE(offset, 42)
    directory.push(record, name)
    offset += header.length + name.length + bytes.length
  }
  const index = Buffer.concat(directory)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50)
  end.writeUInt16LE(directory.length / 2, 8)
  end.writeUInt16LE(directory.length / 2, 10)
  end.writeUInt32LE(index.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...entries, index, end])
}
