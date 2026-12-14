import { chromium } from 'playwright';
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage({viewport:{width:1024,height:1024}});
  page.on('pageerror',error=>console.error(error));
  await page.goto('http://127.0.0.1:1420/scripts/icon.html');
  await page.locator('body[data-ready]').waitFor({timeout:60000});
  await page.locator('canvas').screenshot({path:'public/assets/branding/icon.png',timeout:60000});
} finally {
  await browser.close();
}
