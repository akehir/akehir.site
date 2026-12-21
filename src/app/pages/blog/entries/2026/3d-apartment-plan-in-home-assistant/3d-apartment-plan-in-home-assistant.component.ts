import { Component, ViewEncapsulation } from '@angular/core';
import { BlogEntryContainerComponent } from '../../blog-entry-container.component';
import { Apartment3dDemoComponent } from './apartment-3d-demo.component';

@Component({
  selector: 'ake-blog-3d-apartment-plan-in-home-assistant',
  template: `
    <div>
      <h1>3D Apartment Plan in Home Assistant</h1>
      <p><em>Published: 2026-12-21</em></p>
      <p>
        I've had the itch to get a proper 3D view of our apartment into Home
        Assistant for a while. There are a few floor plan cards out there, but
        the good interactive ones want admin access, HACS or model files
        uploaded to
        <code>/config/www</code> — and I didn't want to give my dashboard
        automation any of that.
      </p>
      <p>
        The result runs in two flavors: an interactive scene right below (it is
        the same renderer that powers my Home Assistant dashboard), and a
        standalone page that Home Assistant embeds directly, no admin token
        required.
      </p>
      <p>
        Drag to rotate, scroll to zoom, click a room for name, area and
        dimensions. The room dimensions were reconstructed from a scan of the
        original floor plan, not measured with a tape — the balcony is in the
        right place now, though, after four corrections. The Home Assistant
        embedding page lives at
        <a href="/assets/demos/apartment-3d/">/assets/demos/apartment-3d/</a>.
      </p>
    </div>
    <ake-apartment-3d-demo></ake-apartment-3d-demo>
    <ake-blog-entry-container></ake-blog-entry-container>
  `,
  styleUrls: [],
  encapsulation: ViewEncapsulation.None,
  imports: [BlogEntryContainerComponent, Apartment3dDemoComponent],
})
export class ThreeDApartmentPlanInHomeAssistantComponent {}
