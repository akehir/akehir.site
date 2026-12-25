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
        I have been harnessing the power of ai / llms to finally get some home
        assistant configs going.
      </p>
      <p>
        Until now, my smart home consisted of a whole lot of broken
        functionalities due to trying out new things and never finishing them.
        For example, the smart lights were relegated to being dumb lights,
        because the lights and their buttons were paired, but they were not
        wired up.
      </p>
      <p>
        Enter hermes: armed with an home assistant token, hermes can setup
        automations and finally configure everything. With a few prompts and
        some patience, I had a fully working home setup. Rather easily, ai
        empowered the whole setup / programming of home assistant.
      </p>
      <p>
        Overall, I think ai make quite a good combination with home assistant.
        They take the tedium and technology out of managing a custom built smart
        home and make the whole thing accessible.
      </p>
      <p>
        Anyways, I wanted a 3d view / plan of my apartment, and while I had a 2d
        plan / drawing in a pdf, I yearned for something fancier. Hermes to the
        task!
      </p>
      <p>
        Access the demo in full screen
        <a target="_blank" href="/assets/demos/apartment-3d/">here</a>.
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
