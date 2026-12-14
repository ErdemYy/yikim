import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
const labels={intro:'İlk Yıkım',domino:'Domino',collision:'Çarpışma Laboratuvarı',gravity:'Yerçekimi Odası',glass:'Cam Dünyası',wood:'Ahşap Atölyesi',rubble:'Enkaz Alanı',empty:'Boş Stüdyo'};
const browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']});
const output='docs/screenshots/preview-source';
await mkdir(output,{recursive:true});
try {
  const page=await browser.newPage({viewport:{width:1110,height:900}});
  page.on('pageerror',error=>console.error(error));
  await page.goto('http://127.0.0.1:1420/');
  await page.locator('.startup').waitFor({state:'hidden'});
  for(const [id,label] of Object.entries(labels)){
    await page.getByRole('button',{name:'Tüm senaryolar',exact:true}).click();
    await page.locator('dialog').getByRole('button',{name:label,exact:true}).click();
    await page.waitForTimeout(320);
    const waiting=page.waitForEvent('download',{timeout:45000});
    await page.getByRole('button',{name:'PNG yakala',exact:true}).click();
    const png=await waiting;
    await png.saveAs(output+'/'+id+'.png');
  }
} finally {
  await browser.close();
}
