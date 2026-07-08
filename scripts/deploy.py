import os
import paramiko
import glob
import time
import sys
import io

# Fix stdout encoding for Windows console
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

# Read password from local file or environment variable
password = os.environ.get("SSH_PASSWORD")
if not password:
    pw_file = os.path.join(os.path.dirname(__file__), "..", "ssh密码.txt")
    if os.path.exists(pw_file):
        with open(pw_file, "r", encoding="utf-8") as f:
            password = f.read().strip()

if not password:
    print("ERROR: SSH Password not found. Set SSH_PASSWORD env var or create ssh密码.txt.")
    sys.exit(1)

is_hot = "--hot" in sys.argv or os.environ.get("HOT_PATCH") == "true"
if is_hot:
    print("🔥 RUNNING IN HOT PATCH MODE - ZERO DOWNTIME")

ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())

print("Connecting to 39.105.218.65...")
ssh.connect("39.105.218.65", username="Administrator", password=password, timeout=15)
sftp = ssh.open_sftp()

base = "C:/apps/threebody"

# 清理远程不需要的私人文档与脚本
print("Cleaning up remote documents and scripts...")
ssh.exec_command("del /F /Q C:\\apps\\threebody\\README.md 2>nul")
ssh.exec_command("del /F /Q C:\\apps\\threebody\\AGENT.md 2>nul")
ssh.exec_command("rmdir /S /Q C:\\apps\\threebody\\scripts 2>nul")

def ensure_dir(p):
    d = "/".join(p.split("/")[:-1])
    parts = d.split("/")
    for i in range(1, len(parts)+1):
        sub = "/".join(parts[:i])
        try:
            sftp.stat(sub)
        except:
            try:
                sftp.mkdir(sub)
            except:
                pass

def should_skip(filepath):
    normalized = filepath.replace("\\", "/")
    # 过滤掉不需要上传的目录与文件
    skip_patterns = [
        "__pycache__", ".git/", "node_modules/", "tests/", "docs/",
        "卡牌美术/", "结算动画/", "《三体•黑暗森林》桌游玩法特色.mp4",
        "ssh密码.txt", "README.md", "AGENT.md", "scripts/"
    ]
    for pattern in skip_patterns:
        if pattern in normalized:
            return True
    return False

if not is_hot:
    # Stop the server first
    print("Stopping server (schtasks /End)...")
    ssh.exec_command("schtasks /End /TN ThreeBodyDarkForest")
    time.sleep(2)

    print("Killing lingering node processes...")
    ssh.exec_command("taskkill /F /IM node.exe 2>nul")
    time.sleep(2)
else:
    print("Skipping service stop. Server remains active.")

# Upload dist, server, src, public, output_cards, scripts, configurations, and assets
print("\nUploading source codes, configurations, and assets...")
count = 0
skipped = 0

patterns = [
    "dist/**/*", "server/**/*", "src/**/*", "public/**/*", 
    "output_cards/**/*", "scripts/**/*", "*.png", "*.json",
    "start.cmd"
]

for pattern in patterns:
    for f in glob.glob(pattern, recursive=True):
        if os.path.isfile(f):
            if should_skip(f):
                continue
            rp = base + "/" + f.replace("\\", "/")
            ensure_dir(rp)
            try:
                skip = False
                try:
                    r_stat = sftp.stat(rp)
                    if r_stat.st_size == os.path.getsize(f) and abs(r_stat.st_mtime - os.path.getmtime(f)) < 2:
                        skip = True
                except IOError:
                    pass

                if not skip:
                    sftp.put(f, rp)
                    count += 1
                    print(f"  [已上传] {rp}")
                else:
                    skipped += 1
            except Exception as e:
                print(f"  FAIL {rp}: {e}")

# Upload root level config files
print("\nUploading root level config files...")
for f in ["package.json", "package-lock.json", "tsconfig.json", "vite.config.ts"]:
    if os.path.isfile(f):
        rp = base + "/" + f.replace("\\", "/")
        ensure_dir(rp)
        try:
            skip = False
            try:
                r_stat = sftp.stat(rp)
                if r_stat.st_size == os.path.getsize(f) and abs(r_stat.st_mtime - os.path.getmtime(f)) < 2:
                    skip = True
            except IOError:
                pass

            if not skip:
                sftp.put(f, rp)
                count += 1
                print(f"  [已上传] {rp}")
            else:
                skipped += 1
        except Exception as e:
            print(f"  FAIL {rp}: {e}")

print(f"\nTotal uploaded: {count} files, skipped: {skipped} unchanged files")

if is_hot:
    print("\nTriggering hot patch core reload on server...")
    _, o, e = ssh.exec_command("curl -X POST -s http://127.0.0.1/api/hot-patch")
    out = o.read().decode("utf-8", errors="replace")
    err = e.read().decode("utf-8", errors="replace")
    print("Response from server:", out)
    if err:
        print("STDERR:", err)
else:
    # Install dependencies
    print("\nInstalling npm dependencies on server...")
    cmd = "cd /d C:\\apps\\threebody && npm install"
    _, o, e = ssh.exec_command(cmd)
    out = o.read().decode("utf-8", errors="replace")
    err = e.read().decode("utf-8", errors="replace")
    print(out[-800:] if len(out) > 800 else out)
    if err:
        print("STDERR:", err[-800:])

    # Register or update Scheduled Task
    print("\nRegistering scheduled task (ThreeBodyDarkForest)...")
    reg_cmd = 'schtasks /Create /TN "ThreeBodyDarkForest" /TR "cmd.exe /c C:\\apps\\threebody\\start.cmd" /SC ONSTART /RU "SYSTEM" /RL HIGHEST /F'
    _, o, e = ssh.exec_command(reg_cmd)
    out = o.read().decode("gbk", errors="replace")
    err = e.read().decode("gbk", errors="replace")
    print(out)
    if err:
        print("STDERR:", err)

    # Start server
    print("\nStarting server...")
    _, o, e = ssh.exec_command("schtasks /Run /TN ThreeBodyDarkForest")
    print(f"  Start exit={o.channel.recv_exit_status()}")
    time.sleep(5)

    # Verify
    print("\nVerifying server endpoint...")
    _, o, _ = ssh.exec_command("curl -I -s http://127.0.0.1/assets/brand-logo.png")
    out = o.read().decode("utf-8", errors="replace")[:300]
    print(f"  HTTP Headers:\n{out}")

sftp.close()
ssh.close()
print("\nDeploy done!")
