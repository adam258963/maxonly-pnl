'use strict';
// Set only in the release build. Never accept an update host from a website.
const repo=process.env.PNL_RELEASE_REPOSITORY;
if(!repo||! /^[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9_.-]+$/.test(repo))throw Error('PNL_RELEASE_REPOSITORY must be the approved public GitHub owner/repository.');
const [owner,name]=repo.split('/');
module.exports={
 appId:'com.maxonly.pnlstudio',productName:'MaxOnly PnL Studio',
 directories:{output:'dist'},
 files:['THIRD_PARTY.md','*.js','*.cjs','*.html','*.css','package.json','desktop/main.cjs','desktop/pocket.cjs','desktop/updates.cjs','desktop/icon.png','!data/**','!test/**','!dist/**'],
 asar:true,asarUnpack:['node_modules/**','screenshot-worker.cjs','screenshot-parser.cjs'],
 win:{target:['nsis'],executableName:'MaxOnly-PnL',signAndEditExecutable:false},
 nsis:{oneClick:true,perMachine:false,deleteAppDataOnUninstall:false,createDesktopShortcut:true,createStartMenuShortcut:true,artifactName:'MaxOnly-PnL-Setup-${version}.${ext}'},
 publish:[{provider:'github',owner,repo:name,releaseType:'draft'}]
};
