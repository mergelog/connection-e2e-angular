import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterOutlet],
  template: `
    <header class="site-header">
      <a routerLink="/" class="brand"
        ><span class="brand-icon">C</span> Connection<span class="brand-sub">WORKSPACE</span></a
      >
      <span class="header-note">プロジェクトを、着実に前へ。</span>
    </header>
    <main><router-outlet /></main>
    <footer>Connection Workspace · チームの仕事をひとつの場所に</footer>
  `,
})
export class App {}
