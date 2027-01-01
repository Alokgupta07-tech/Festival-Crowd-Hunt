"""Build a test APK from the same HTML used for offline browser play. See PLAY-FIRST.md."""
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess,os,shutil,zipfile
root=Path(__file__).resolve().parent
out=root.parent/'local'
sdk=Path(os.getenv('ANDROID_HOME',Path.home()/'Android'/'Sdk'))
tools=Path(os.getenv('TOOLS_DIR',sdk/'build-tools'/'35.0.0')).resolve()
platform=Path(os.getenv('PLATFORM_JAR',sdk/'platforms'/'android-35'/'android.jar')).resolve()
def tool(name):
    return str(tools/(name+('' if os.name!='nt' else '.bat' if name in ['d8','apksigner'] else '.exe')))
def run(*args):
    subprocess.run(list(map(str,args)),check=True)
with TemporaryDirectory() as tmp:
    build=Path(tmp)
    for d in ['classes','assets','dex']:(build/d).mkdir()
    shutil.copyfile(out/'Lantern-Run.html',build/'assets/index.html')
    run(tool('aapt2'),'compile','--dir',root/'res','-o',build/'res.zip')
    run(tool('aapt2'),'link','-o',build/'app.apk','--manifest',root/'AndroidManifest.xml','-I',platform,'-A',build/'assets',build/'res.zip')
    compiler=['java','-jar',os.environ['ECJ_JAR'],'-proc:none'] if 'ECJ_JAR' in os.environ else ['javac']
    run(*compiler,'-source','8','-target','8','-bootclasspath',platform,'-d',build/'classes',root/'MarketActivity.java')
    run(tool('d8'),'--min-api','26','--lib',platform,'--output',build/'dex',*(build/'classes').rglob('*.class'))
    with zipfile.ZipFile(build/'app.apk','a') as z:z.write(build/'dex/classes.dex','classes.dex')
    run(tool('zipalign'),'-f','4',build/'app.apk',build/'aligned.apk')
    key=Path(os.getenv('TEST_KEY',Path.home()/'.android'/'lantern-test.jks')).resolve()
    key.parent.mkdir(parents=True,exist_ok=True)
    if not key.exists():
        run('keytool','-genkeypair','-keystore',key,'-storepass','android','-keypass','android','-alias','androiddebugkey','-keyalg','RSA','-keysize','2048','-validity','3650','-dname','CN=Lantern Run Local Test')
    apk=out/'Lantern-Run-Test.apk'
    run(tool('apksigner'),'sign','--ks',key,'--ks-pass','pass:android','--ks-key-alias','androiddebugkey','--out',apk,build/'aligned.apk')
    run(tool('apksigner'),'verify','--verbose',apk)
    run(tool('zipalign'),'-c','4',apk)
    with zipfile.ZipFile(apk) as z:
        assert not z.testzip() and 'classes.dex' in z.namelist()
        assert z.read('assets/index.html')==(out/'Lantern-Run.html').read_bytes()
    print('Embedded game matches the browser build.')
