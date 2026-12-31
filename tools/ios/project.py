"""Writes ios/MagusValley.xcodeproj from the files that are in ios/MagusValley. Run it after adding or removing a Swift file."""
import hashlib, pathlib
root = pathlib.Path(__file__).resolve().parents[2] / 'ios'
def uid(name): return hashlib.md5(name.encode()).hexdigest()[:24].upper()
def q(s): return s if all(c.isalnum() or c in '._/' for c in s) and s else '"' + s.replace('"', '\\"') + '"'
swift = sorted(p.name for p in (root / 'MagusValley').glob('*.swift')); tests = sorted(p.name for p in (root / 'Tests').glob('*.swift')); units = sorted(p.name for p in (root / 'UnitTests').glob('*.swift'))
ADS = ('https://github.com/googleads/swift-package-manager-google-mobile-ads.git', '13.13.0', 'GoogleMobileAds')       # brings Google's consent form (UserMessagingPlatform) with it
res = [('Assets.xcassets', 'folder.assetcatalog', '<group>', 'Assets.xcassets'), ('PrivacyInfo.xcprivacy', 'text.xml', '<group>', 'PrivacyInfo.xcprivacy'), ('www', 'folder', 'SOURCE_ROOT', 'www')]
o = []; add = o.append
add('// !$*UTF8*$!\n{\n\tarchiveVersion = 1;\n\tclasses = {\n\t};\n\tobjectVersion = 56;\n\tobjects = {\n')
for f in swift: add(f'\t\t{uid("b"+f)} /* {f} */ = {{isa = PBXBuildFile; fileRef = {uid("f"+f)} /* {f} */; }};\n')
for f in tests + units: add(f'\t\t{uid("b"+f)} /* {f} */ = {{isa = PBXBuildFile; fileRef = {uid("f"+f)} /* {f} */; }};\n')
add(f'\t\t{uid("bads")} = {{isa = PBXBuildFile; productRef = {uid("pads")}; }};\n\t\t{uid("bstore")} = {{isa = PBXBuildFile; fileRef = {uid("fstore")}; }};\n')
for f, *_ in res: add(f'\t\t{uid("b"+f)} /* {f} */ = {{isa = PBXBuildFile; fileRef = {uid("f"+f)} /* {f} */; }};\n')
add(f'\t\t{uid("proxy")} = {{isa = PBXContainerItemProxy; containerPortal = {uid("project")}; proxyType = 1; remoteGlobalIDString = {uid("app")}; remoteInfo = MagusValley; }};\n')
add(f'\t\t{uid("udep")} = {{isa = PBXTargetDependency; target = {uid("app")}; targetProxy = {uid("proxy")}; }};\n')
add(f'\t\t{uid("dep")} = {{isa = PBXTargetDependency; target = {uid("app")}; targetProxy = {uid("proxy")}; }};\n')
for f in swift + tests + units: add(f'\t\t{uid("f"+f)} /* {f} */ = {{isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = {q(f)}; sourceTree = "<group>"; }};\n')
for f, kind, tree, path in res: add(f'\t\t{uid("f"+f)} /* {f} */ = {{isa = PBXFileReference; lastKnownFileType = {kind}; path = {q(path)}; sourceTree = {q(tree)}; }};\n')
add(f'\t\t{uid("fInfo")} /* Info.plist */ = {{isa = PBXFileReference; lastKnownFileType = text.plist.xml; path = Info.plist; sourceTree = "<group>"; }};\n')
add(f'\t\t{uid("fconf")} /* App.xcconfig */ = {{isa = PBXFileReference; lastKnownFileType = text.xcconfig; path = Config/App.xcconfig; sourceTree = "<group>"; }};\n')
add(f'\t\t{uid("fstore")} /* Shop.storekit */ = {{isa = PBXFileReference; lastKnownFileType = text; path = Shop.storekit; sourceTree = "<group>"; }};\n')
add(f'\t\t{uid("uproduct")} /* ShopTests.xctest */ = {{isa = PBXFileReference; explicitFileType = wrapper.cfbundle; includeInIndex = 0; path = ShopTests.xctest; sourceTree = BUILT_PRODUCTS_DIR; }};\n')
add(f'\t\t{uid("product")} /* MagusValley.app */ = {{isa = PBXFileReference; explicitFileType = wrapper.application; includeInIndex = 0; path = MagusValley.app; sourceTree = BUILT_PRODUCTS_DIR; }};\n')
add(f'\t\t{uid("tproduct")} /* PlayTests.xctest */ = {{isa = PBXFileReference; explicitFileType = wrapper.cfbundle; includeInIndex = 0; path = PlayTests.xctest; sourceTree = BUILT_PRODUCTS_DIR; }};\n')
kids = lambda names: ' '.join(uid('f' + n) + ',' for n in names)
add(f'\t\t{uid("gapp")} = {{isa = PBXGroup; children = ({kids(swift + ["Info"] + [r[0] for r in res[:2]])} ); path = MagusValley; sourceTree = "<group>"; }};\n')
add(f'\t\t{uid("gtest")} = {{isa = PBXGroup; children = ({kids(tests)} ); path = Tests; sourceTree = "<group>"; }};\n')
add(f'\t\t{uid("gunit")} = {{isa = PBXGroup; children = ({kids(units + ["store"])} ); path = UnitTests; sourceTree = "<group>"; }};\n')
add(f'\t\t{uid("gprod")} = {{isa = PBXGroup; children = ({uid("product")}, {uid("tproduct")}, {uid("uproduct")}, ); name = Products; sourceTree = "<group>"; }};\n')
add(f'\t\t{uid("groot")} = {{isa = PBXGroup; children = ({uid("gapp")}, {uid("fwww")}, {uid("fconf")}, {uid("gtest")}, {uid("gunit")}, {uid("gprod")}, ); sourceTree = "<group>"; }};\n')
add(f'\t\t{uid("src")} = {{isa = PBXSourcesBuildPhase; buildActionMask = 2147483647; files = ({" ".join(uid("b"+f)+"," for f in swift)} ); runOnlyForDeploymentPostprocessing = 0; }};\n')
add(f'\t\t{uid("res")} = {{isa = PBXResourcesBuildPhase; buildActionMask = 2147483647; files = ({" ".join(uid("b"+r[0])+"," for r in res)} ); runOnlyForDeploymentPostprocessing = 0; }};\n')
add(f'\t\t{uid("tsrc")} = {{isa = PBXSourcesBuildPhase; buildActionMask = 2147483647; files = ({" ".join(uid("b"+f)+"," for f in tests)} ); runOnlyForDeploymentPostprocessing = 0; }};\n')
add(f'\t\t{uid("usrc")} = {{isa = PBXSourcesBuildPhase; buildActionMask = 2147483647; files = ({" ".join(uid("b"+f)+"," for f in units)} ); runOnlyForDeploymentPostprocessing = 0; }};\n')
add(f'\t\t{uid("ures")} = {{isa = PBXResourcesBuildPhase; buildActionMask = 2147483647; files = ({uid("bstore")}, ); runOnlyForDeploymentPostprocessing = 0; }};\n')
add(f'\t\t{uid("lib")} = {{isa = PBXFrameworksBuildPhase; buildActionMask = 2147483647; files = ({uid("bads")}, ); runOnlyForDeploymentPostprocessing = 0; }};\n')
add(f'\t\t{uid("package")} = {{isa = XCRemoteSwiftPackageReference; repositoryURL = "{ADS[0]}"; requirement = {{ kind = exactVersion; version = {ADS[1]}; }}; }};\n')
add(f'\t\t{uid("pads")} /* {ADS[2]} */ = {{isa = XCSwiftPackageProductDependency; package = {uid("package")}; productName = {ADS[2]}; }};\n')
def settings(d): return '{ ' + ' '.join(f'{k} = {q(str(v))};' for k, v in d.items()) + ' }'
def configs(name, common, debug, release, base=None):
    b = f'baseConfigurationReference = {base}; ' if base else ''
    for c, extra in (('Debug', debug), ('Release', release)): add(f'\t\t{uid(name+c)} /* {c} */ = {{isa = XCBuildConfiguration; {b}buildSettings = {settings({**common, **extra})}; name = {c}; }};\n')
    add(f'\t\t{uid(name+"list")} = {{isa = XCConfigurationList; buildConfigurations = ({uid(name+"Debug")}, {uid(name+"Release")}, ); defaultConfigurationIsVisible = 0; defaultConfigurationName = Release; }};\n')
configs('project', dict(ALWAYS_SEARCH_USER_PATHS='NO', CLANG_ENABLE_MODULES='YES', CLANG_ENABLE_OBJC_ARC='YES', IPHONEOS_DEPLOYMENT_TARGET='26.0', SDKROOT='iphoneos', SWIFT_VERSION='5.0', GCC_WARN_UNUSED_VARIABLE='YES', ENABLE_USER_SCRIPT_SANDBOXING='YES', DEAD_CODE_STRIPPING='YES'),
        dict(ONLY_ACTIVE_ARCH='YES', SWIFT_ACTIVE_COMPILATION_CONDITIONS='DEBUG', SWIFT_OPTIMIZATION_LEVEL='-Onone', DEBUG_INFORMATION_FORMAT='dwarf', ENABLE_TESTABILITY='YES'),
        dict(SWIFT_COMPILATION_MODE='wholemodule', SWIFT_OPTIMIZATION_LEVEL='-O', DEBUG_INFORMATION_FORMAT='dwarf-with-dsym', VALIDATE_PRODUCT='YES'))
configs('app', dict(ASSETCATALOG_COMPILER_APPICON_NAME='AppIcon', CODE_SIGN_STYLE='Automatic', INFOPLIST_FILE='MagusValley/Info.plist', LD_RUNPATH_SEARCH_PATHS='$(inherited) @executable_path/Frameworks', OTHER_LDFLAGS='$(inherited) -ObjC', PRODUCT_NAME='MagusValley', TARGETED_DEVICE_FAMILY='1', SUPPORTS_MACCATALYST='NO', SUPPORTS_MAC_DESIGNED_FOR_IPHONE_IPAD='NO', SUPPORTS_XR_DESIGNED_FOR_IPHONE_IPAD='NO', SWIFT_EMIT_LOC_STRINGS='NO'), {}, {}, uid('fconf'))
configs('tests', dict(CODE_SIGN_STYLE='Automatic', GENERATE_INFOPLIST_FILE='YES', PRODUCT_BUNDLE_IDENTIFIER='com.zubersss.magusvalley.tests', PRODUCT_NAME='PlayTests', TARGETED_DEVICE_FAMILY='1', TEST_TARGET_NAME='MagusValley', CURRENT_PROJECT_VERSION='1', MARKETING_VERSION='1.0'), {}, {})
configs('unit', dict(BUNDLE_LOADER='$(TEST_HOST)', CODE_SIGN_STYLE='Automatic', GENERATE_INFOPLIST_FILE='YES', PRODUCT_BUNDLE_IDENTIFIER='com.zubersss.magusvalley.unit', PRODUCT_NAME='ShopTests', TARGETED_DEVICE_FAMILY='1', TEST_HOST='$(BUILT_PRODUCTS_DIR)/MagusValley.app/MagusValley', CURRENT_PROJECT_VERSION='1', MARKETING_VERSION='1.0'), {}, {})
add(f'\t\t{uid("app")} /* MagusValley */ = {{isa = PBXNativeTarget; buildConfigurationList = {uid("applist")}; buildPhases = ({uid("src")}, {uid("lib")}, {uid("res")}, ); buildRules = ( ); dependencies = ( ); packageProductDependencies = ({uid("pads")}, ); name = MagusValley; productName = MagusValley; productReference = {uid("product")}; productType = "com.apple.product-type.application"; }};\n')
add(f'\t\t{uid("tests")} /* PlayTests */ = {{isa = PBXNativeTarget; buildConfigurationList = {uid("testslist")}; buildPhases = ({uid("tsrc")}, ); buildRules = ( ); dependencies = ({uid("dep")}, ); name = PlayTests; productName = PlayTests; productReference = {uid("tproduct")}; productType = "com.apple.product-type.bundle.ui-testing"; }};\n')
add(f'\t\t{uid("unit")} /* ShopTests */ = {{isa = PBXNativeTarget; buildConfigurationList = {uid("unitlist")}; buildPhases = ({uid("usrc")}, {uid("ures")}, ); buildRules = ( ); dependencies = ({uid("udep")}, ); name = ShopTests; productName = ShopTests; productReference = {uid("uproduct")}; productType = "com.apple.product-type.bundle.unit-test"; }};\n')
add(f'\t\t{uid("project")} = {{isa = PBXProject; attributes = {{ BuildIndependentTargetsInParallel = 1; LastUpgradeCheck = 2600; TargetAttributes = {{ {uid("app")} = {{ CreatedOnToolsVersion = 26.0; }}; {uid("tests")} = {{ CreatedOnToolsVersion = 26.0; TestTargetID = {uid("app")}; }}; {uid("unit")} = {{ CreatedOnToolsVersion = 26.0; TestTargetID = {uid("app")}; }}; }}; }}; buildConfigurationList = {uid("projectlist")}; compatibilityVersion = "Xcode 14.0"; developmentRegion = en; hasScannedForEncodings = 0; knownRegions = (en, Base, ); mainGroup = {uid("groot")}; packageReferences = ({uid("package")}, ); productRefGroup = {uid("gprod")}; projectDirPath = ""; projectRoot = ""; targets = ({uid("app")}, {uid("tests")}, {uid("unit")}, ); }};\n')
add(f'\t}};\n\trootObject = {uid("project")};\n}}\n')
(root / 'MagusValley.xcodeproj/project.pbxproj').write_text(''.join(o))
ref = lambda k, n, p: f'<BuildableReference BuildableIdentifier = "primary" BlueprintIdentifier = "{uid(k)}" BuildableName = "{p}" BlueprintName = "{n}" ReferencedContainer = "container:MagusValley.xcodeproj"></BuildableReference>'
A, T, U = ref('app', 'MagusValley', 'MagusValley.app'), ref('tests', 'PlayTests', 'PlayTests.xctest'), ref('unit', 'ShopTests', 'ShopTests.xctest')
STORE = '<StoreKitConfigurationFileReference identifier = "../UnitTests/Shop.storekit"></StoreKitConfigurationFileReference>'        # Xcode's own play shop: nothing real is bought
(root / 'MagusValley.xcodeproj/xcshareddata/xcschemes/MagusValley.xcscheme').write_text(f'''<?xml version="1.0" encoding="UTF-8"?>
<Scheme LastUpgradeVersion = "2600" version = "1.7">
   <BuildAction parallelizeBuildables = "YES" buildImplicitDependencies = "YES"><BuildActionEntries><BuildActionEntry buildForTesting = "YES" buildForRunning = "YES" buildForProfiling = "YES" buildForArchiving = "YES" buildForAnalyzing = "YES">{A}</BuildActionEntry></BuildActionEntries></BuildAction>
   <TestAction buildConfiguration = "Debug" selectedDebuggerIdentifier = "Xcode.DebuggerFoundation.Debugger.LLDB" selectedLauncherIdentifier = "Xcode.DebuggerFoundation.Launcher.LLDB" shouldUseLaunchSchemeArgsEnv = "YES"><Testables><TestableReference skipped = "NO">{T}</TestableReference><TestableReference skipped = "NO">{U}</TestableReference></Testables></TestAction>
   <LaunchAction buildConfiguration = "Debug" selectedDebuggerIdentifier = "Xcode.DebuggerFoundation.Debugger.LLDB" selectedLauncherIdentifier = "Xcode.DebuggerFoundation.Launcher.LLDB" launchStyle = "0" useCustomWorkingDirectory = "NO" ignoresPersistentStateOnLaunch = "NO" debugDocumentVersioning = "YES" allowLocationSimulation = "NO"><BuildableProductRunnable runnableDebuggingMode = "0">{A}</BuildableProductRunnable>{STORE}</LaunchAction>
   <ProfileAction buildConfiguration = "Release" shouldUseLaunchSchemeArgsEnv = "YES" savedToolIdentifier = "" useCustomWorkingDirectory = "NO" debugDocumentVersioning = "YES"><BuildableProductRunnable runnableDebuggingMode = "0">{A}</BuildableProductRunnable></ProfileAction>
   <AnalyzeAction buildConfiguration = "Debug"></AnalyzeAction>
   <ArchiveAction buildConfiguration = "Release" revealArchiveInOrganizer = "YES"></ArchiveAction>
</Scheme>
''')
