-- Pure-Lua stand-in for the lua-utf8 module on Linux/macOS, where PoB2's Windows lua-utf8.dll cannot load.
-- Covers what PoB2 calls (find/gsub/match/next/reverse/sub); the byte-based string functions are
-- fine for those uses since the patterns involved are ASCII and the separators are copied as whole strings.
local utf8lib = {}

local function chars(s)
	local out = {}
	for ch in s:gmatch("[%z\1-\127\194-\244][\128-\191]*") do out[#out + 1] = ch end
	return out
end

function utf8lib.reverse(s)
	local c = chars(s)
	local n = #c
	for i = 1, math.floor(n / 2) do c[i], c[n - i + 1] = c[n - i + 1], c[i] end
	return table.concat(c)
end

function utf8lib.len(s) return #chars(s) end

function utf8lib.sub(s, i, j)
	local c = chars(s)
	local n = #c
	i = i or 1
	j = j or -1
	if i < 0 then i = math.max(n + i + 1, 1) elseif i == 0 then i = 1 end
	if j < 0 then j = n + j + 1 elseif j > n then j = n end
	if i > j then return "" end
	return table.concat(c, "", i, j)
end

-- Next character start after byte position i (i = 0 or nil: first); returns the new position and the character.
function utf8lib.next(s, i)
	i = (i or 0) + 1
	if i > #s then return nil end
	local b = s:byte(i)
	local len = b >= 240 and 4 or b >= 224 and 3 or b >= 192 and 2 or 1
	return i, s:sub(i, i + len - 1)
end

function utf8lib.char(...)
	local t = { ... }
	for k, v in ipairs(t) do t[k] = _G.utf8 and _G.utf8.char and _G.utf8.char(v) or string.char(v) end
	return table.concat(t)
end

utf8lib.find = string.find
utf8lib.gsub = string.gsub
utf8lib.match = string.match
utf8lib.gmatch = string.gmatch
utf8lib.lower = string.lower
utf8lib.upper = string.upper
utf8lib.format = string.format
utf8lib.rep = string.rep
utf8lib.byte = string.byte

return utf8lib
